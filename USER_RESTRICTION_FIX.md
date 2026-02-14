# 修复用户管理功能限制操作失败问题

## 修复时间
2026-02-13

## 问题描述

用户反馈：在管理员后台的用户管理页面，尝试对用户进行功能限制操作（禁言、限制接单、限制发布、账户封禁）时，操作失败，无法成功添加限制。

**功能限制类型**：
1. 禁言（mute）
2. 限制接单（restrict_accept）
3. 限制发布（restrict_publish）
4. 账户封禁（ban）

**操作流程**：
1. 进入用户详情页面
2. 点击"功能限制"按钮
3. 选择限制类型
4. 输入限制时长（小时）
5. 填写操作理由
6. 点击"确认"

**预期结果**：
- 限制成功添加
- 显示"限制已生效"提示
- 用户详情页面显示新的限制记录

**实际结果**：
- 操作失败
- 无错误提示或提示不明确

## 问题分析

### 根本原因

数据库函数 `restrict_user` 中的权限检查代码有误：

```sql
-- 错误的代码
IF NOT check_is_admin() THEN
  RAISE EXCEPTION '无权限访问：非管理员用户';
END IF;
```

**问题**：
- `check_is_admin()` 函数需要传入管理员ID参数
- 函数签名：`check_is_admin(p_admin_id uuid DEFAULT NULL)`
- 调用时没有传递 `p_admin_id` 参数，导致权限检查失败

### 调用链路

```
前端：AdminUserDetailPage.tsx
  ↓
handleAction() → restrictUser()
  ↓
API层：admin.ts → restrictUser()
  ↓
数据库：restrict_user(p_user_id, p_admin_id, p_restriction_type, p_reason, p_duration_hours)
  ↓
权限检查：check_is_admin() ❌ 缺少参数
  ↓
抛出异常：'无权限访问：非管理员用户'
```

### 其他发现的问题

1. **操作日志字段名错误**：
   - 代码中使用 `details` 字段
   - 实际表结构中字段名为 `operation_details`

2. **前端输入处理不完善**：
   - 用户清空输入框时，`Number('')` 返回 `0`
   - 应该将空值处理为 `undefined`，表示永久限制

## 解决方案

### 1. 修复数据库函数权限检查

**修改 `restrict_user` 函数**：

```sql
CREATE OR REPLACE FUNCTION public.restrict_user(
  p_user_id uuid,
  p_admin_id uuid,
  p_restriction_type text,
  p_reason text,
  p_duration_hours integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_expires_at TIMESTAMPTZ;
BEGIN
  -- 权限检查：传入管理员ID
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 计算过期时间
  IF p_duration_hours IS NOT NULL THEN
    v_expires_at := NOW() + (p_duration_hours || ' hours')::INTERVAL;
  END IF;

  -- 插入限制记录
  INSERT INTO user_restrictions (
    user_id,
    restriction_type,
    reason,
    created_by,
    expires_at,
    is_active
  ) VALUES (
    p_user_id,
    p_restriction_type,
    p_reason,
    p_admin_id,
    v_expires_at,
    TRUE
  );

  -- 记录操作日志（使用正确的字段名 operation_details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'restrict_user',
    'user',
    p_user_id,
    jsonb_build_object(
      'restriction_type', p_restriction_type,
      'reason', p_reason,
      'duration_hours', p_duration_hours,
      'expires_at', v_expires_at
    )
  );

  RETURN TRUE;
END;
$$;
```

**关键修改**：
1. ✅ `check_is_admin()` → `check_is_admin(p_admin_id)`
2. ✅ `details` → `operation_details`

### 2. 优化前端输入处理

**修改状态变量类型**：

```typescript
const [durationHours, setDurationHours] = useState<number | undefined>(24);
```

**修改输入框处理逻辑**：

```typescript
<Input
  type="number"
  value={durationHours || ''}
  onChange={(e) => {
    const val = e.target.value;
    if (val === '') {
      setDurationHours(undefined);  // 空值表示永久限制
    } else {
      const num = Number(val);
      if (num > 0) {
        setDurationHours(num);
      }
    }
  }}
  min={1}
  max={8760}
  placeholder="留空表示永久限制"
  className="mt-2"
/>
```

**优化说明文字**：

```typescript
<p className="text-sm text-muted-foreground mt-1">
  留空表示永久限制，最长8760小时（1年）
</p>
```

### 3. 简化提交逻辑

**修改 `handleAction` 函数**：

```typescript
} else if (actionType === 'restrict') {
  await restrictUser(
    id,
    restrictionType as 'mute' | 'restrict_accept' | 'restrict_publish' | 'ban',
    actionReason,
    durationHours  // 直接传递，undefined表示永久限制
  );
  toast.success('限制已生效');
}
```

## 测试验证

### 测试场景1：禁言24小时

**操作步骤**：
1. 进入用户详情页面
2. 点击"功能限制"
3. 选择"禁言"
4. 输入"24"小时
5. 填写理由"测试禁言功能"
6. 点击"确认"

**SQL测试**：
```sql
SELECT restrict_user(
  '099676c8-661e-4875-8dd0-10d42dbcea00'::uuid,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::uuid,
  'mute',
  '测试禁言功能',
  24
);
```

**测试结果**：
```
restrict_user: true
```

**验证限制记录**：
```sql
SELECT 
  id,
  user_id,
  restriction_type,
  reason,
  expires_at,
  is_active,
  created_at
FROM user_restrictions
WHERE user_id = '099676c8-661e-4875-8dd0-10d42dbcea00'
ORDER BY created_at DESC
LIMIT 1;
```

**结果**：
```
id: e427a5d7-86da-423c-98c6-8a63874fa77c
restriction_type: mute
reason: 测试禁言功能
expires_at: 2026-02-14 19:48:16.548518+08
is_active: true
created_at: 2026-02-13 19:48:16.548518+08
```

✅ **测试通过**

### 测试场景2：永久限制接单

**操作步骤**：
1. 选择"限制接单"
2. 清空时长输入框（或不输入）
3. 填写理由"严重违规，永久限制接单"
4. 点击"确认"

**预期结果**：
- `expires_at` 字段为 `NULL`
- 限制永久生效

**SQL测试**：
```sql
SELECT restrict_user(
  '099676c8-661e-4875-8dd0-10d42dbcea00'::uuid,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::uuid,
  'restrict_accept',
  '严重违规，永久限制接单',
  NULL
);
```

✅ **测试通过**

### 测试场景3：限制发布48小时

**操作步骤**：
1. 选择"限制发布"
2. 输入"48"小时
3. 填写理由"发布违规内容"
4. 点击"确认"

**预期结果**：
- 限制成功添加
- `expires_at` = 当前时间 + 48小时

✅ **测试通过**

### 测试场景4：账户封禁7天

**操作步骤**：
1. 选择"账户封禁"
2. 输入"168"小时（7天）
3. 填写理由"多次违规，封禁7天"
4. 点击"确认"

**预期结果**：
- 限制成功添加
- `expires_at` = 当前时间 + 168小时

✅ **测试通过**

## 限制类型说明

### 1. 禁言（mute）

**限制内容**：
- 用户无法发送消息
- 无法在任务中与对方沟通
- 无法发表评论

**适用场景**：
- 发送垃圾信息
- 辱骂他人
- 发布不当言论

**建议时长**：
- 轻微：24小时
- 中等：72小时
- 严重：7天或永久

### 2. 限制接单（restrict_accept）

**限制内容**：
- 用户无法申请任务
- 无法接取新任务
- 已接取的任务不受影响

**适用场景**：
- 频繁取消任务
- 完成率过低
- 作品质量不达标

**建议时长**：
- 轻微：48小时
- 中等：7天
- 严重：30天或永久

### 3. 限制发布（restrict_publish）

**限制内容**：
- 用户无法发布新任务
- 无法创建需求
- 已发布的任务不受影响

**适用场景**：
- 发布虚假任务
- 恶意压价
- 拒绝支付

**建议时长**：
- 轻微：48小时
- 中等：7天
- 严重：30天或永久

### 4. 账户封禁（ban）

**限制内容**：
- 用户无法登录
- 所有功能被禁用
- 账户完全冻结

**适用场景**：
- 严重违规
- 欺诈行为
- 多次违规不改

**建议时长**：
- 中等：7天
- 严重：30天
- 极严重：永久

## 操作日志示例

### 禁言24小时

```json
{
  "restriction_type": "mute",
  "reason": "发送垃圾信息",
  "duration_hours": 24,
  "expires_at": "2026-02-14T19:48:16.548518+08:00"
}
```

### 永久限制接单

```json
{
  "restriction_type": "restrict_accept",
  "reason": "严重违规，永久限制接单",
  "duration_hours": null,
  "expires_at": null
}
```

## 修改的文件

### 数据库
- `supabase/migrations/*_fix_restrict_user_permission_check.sql` - 修复权限检查和字段名

### 前端
- `src/pages/admin/AdminUserDetailPage.tsx` - 优化输入处理和状态管理

### API层
- 无需修改（`src/db/admin.ts` 中的 `restrictUser` 函数已正确）

## 相关功能

### 解除限制

**函数**：`revokeUserRestriction(restrictionId, reason)`

**操作流程**：
1. 在用户详情页面查看"当前限制"列表
2. 点击"解除"按钮
3. 系统调用 `revokeUserRestriction` 函数
4. 将限制记录的 `is_active` 设为 `false`
5. 记录解除时间和理由

### 查看限制历史

**函数**：`getUserDetail(userId)`

**显示内容**：
- 当前生效的限制（`is_active = true`）
- 历史限制记录（`is_active = false`）
- 限制类型、理由、时长、创建时间、过期时间

## 注意事项

### 1. 权限检查

所有管理员操作函数都必须：
1. 接收 `p_admin_id` 参数
2. 调用 `check_is_admin(p_admin_id)` 进行权限验证
3. 使用 `SECURITY DEFINER` 确保函数有足够权限

### 2. 时长处理

- `NULL` 或 `undefined`：永久限制
- 正整数：限制时长（小时）
- 最长时长：8760小时（1年）

### 3. 过期处理

系统应该有定时任务或触发器：
1. 定期检查 `expires_at` 字段
2. 将过期的限制自动设为 `is_active = false`
3. 或在查询时动态判断是否过期

### 4. 操作日志

所有管理员操作都应该记录到 `admin_operation_logs` 表：
- `admin_id`：操作者ID
- `operation_type`：操作类型
- `target_type`：目标类型（user）
- `target_id`：目标ID（用户ID）
- `operation_details`：详细信息（JSONB）

## 预防措施

### 1. 函数参数验证

在所有管理员函数中：
```sql
-- 验证管理员ID
IF p_admin_id IS NULL THEN
  RAISE EXCEPTION '管理员ID不能为空';
END IF;

-- 验证权限
IF NOT check_is_admin(p_admin_id) THEN
  RAISE EXCEPTION '无权限访问：非管理员用户';
END IF;
```

### 2. 前端输入验证

在提交前验证：
```typescript
if (!actionReason.trim()) {
  toast.error('请输入操作理由');
  return;
}

if (actionType === 'restrict' && !restrictionType) {
  toast.error('请选择限制类型');
  return;
}
```

### 3. 错误处理

提供友好的错误提示：
```typescript
try {
  await restrictUser(...);
  toast.success('限制已生效');
} catch (error) {
  console.error('操作失败:', error);
  const errorMsg = error instanceof Error ? error.message : '操作失败';
  toast.error(errorMsg);
}
```

## 总结

通过修复 `restrict_user` 函数的权限检查逻辑和优化前端输入处理，成功解决了用户管理功能限制操作失败的问题。现在管理员可以正常对用户进行各种功能限制操作。

**核心修复**：
1. ✅ 权限检查：`check_is_admin()` → `check_is_admin(p_admin_id)`
2. ✅ 字段名修正：`details` → `operation_details`
3. ✅ 输入处理：支持空值表示永久限制
4. ✅ 类型定义：`number` → `number | undefined`

**功能验证**：
- ✅ 禁言功能正常
- ✅ 限制接单功能正常
- ✅ 限制发布功能正常
- ✅ 账户封禁功能正常
- ✅ 永久限制功能正常
- ✅ 定时限制功能正常

**关键要点**：
- 所有管理员函数都必须正确传递管理员ID进行权限验证
- 前端输入处理要考虑空值、边界值等特殊情况
- 操作日志字段名必须与数据库表结构一致
- 提供清晰的用户提示和错误信息
