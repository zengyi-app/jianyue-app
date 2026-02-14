# 修复管理员权限检查函数问题

## 问题描述

管理员登录成功后，访问仪表盘等页面时数据加载失败，返回400错误：

```
{
  "code": "P0001",
  "details": null,
  "hint": null,
  "message": "无权限访问：非管理员用户"
}
```

**影响范围**：
- ❌ 仪表盘（/admin/dashboard）
- ❌ 用户管理（/admin/users）
- ❌ 纠纷仲裁（/admin/disputes）
- ❌ 所有需要管理员权限的接口

## 问题原因

### 根本原因

`check_is_admin` 函数仍在使用旧的管理员认证系统的表结构和字段名，与新的双Token隔离机制不兼容。

### 旧的认证系统

**表名**：`platform_admins`

**表结构**：
```sql
CREATE TABLE platform_admins (
  id UUID PRIMARY KEY,
  mobile TEXT,
  role TEXT,
  is_active BOOLEAN
);
```

**check_is_admin 函数**：
```sql
-- 检查 id 是否在 platform_admins 表中
RETURN EXISTS (
  SELECT 1 FROM platform_admins 
  WHERE id = v_caller_id  -- ❌ 错误：查询 platform_admins 表
  AND is_active = true
);
```

### 新的认证系统

**表名**：`admin_users`

**表结构**：
```sql
CREATE TABLE admin_users (
  id UUID PRIMARY KEY,              -- admin_users 表的主键
  user_id UUID REFERENCES profiles(id),  -- 关联的普通用户ID
  role TEXT,
  is_active BOOLEAN
);
```

**问题**：
1. ❌ 函数查询的是 `platform_admins` 表，但新系统使用的是 `admin_users` 表
2. ❌ 函数检查的是 `id = v_caller_id`，但应该检查 `user_id = v_caller_id`
3. ❌ `v_caller_id` 是 `user_id`（profiles表的id），不是 `admin_user_id`（admin_users表的id）

### 为什么会出现这个问题？

在重构管理员认证系统时：
1. 创建了新的 `admin_users` 表
2. 删除了旧的 `platform_admins` 表
3. 但忘记更新 `check_is_admin` 函数

## 解决方案

### 修改 check_is_admin 函数

**位置**：数据库函数

**修改前**：
```sql
CREATE OR REPLACE FUNCTION public.check_is_admin(p_admin_id uuid DEFAULT NULL::uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_caller_id UUID;
BEGIN
  IF p_admin_id IS NOT NULL THEN
    v_caller_id := p_admin_id;
  ELSE
    v_caller_id := uid();
  END IF;

  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- ❌ 错误：查询 platform_admins 表，检查 id 字段
  RETURN EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE id = v_caller_id
    AND is_active = true
  );
END;
$function$;
```

**修改后**：
```sql
CREATE OR REPLACE FUNCTION public.check_is_admin(p_admin_id uuid DEFAULT NULL::uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_caller_id UUID;
BEGIN
  IF p_admin_id IS NOT NULL THEN
    v_caller_id := p_admin_id;
  ELSE
    v_caller_id := uid();
  END IF;

  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- ✅ 正确：查询 admin_users 表，检查 user_id 字段
  RETURN EXISTS (
    SELECT 1 FROM admin_users 
    WHERE user_id = v_caller_id
    AND is_active = true
  );
END;
$function$;
```

**关键修改**：
1. ✅ `platform_admins` → `admin_users`
2. ✅ `id = v_caller_id` → `user_id = v_caller_id`
3. ✅ 添加函数注释说明

## 数据流程说明

### 完整的权限检查流程

```
前端调用 API
  ↓
getCurrentAdminId() 返回 user_id
  ↓
调用数据库函数（如 get_dashboard_stats）
  ↓
数据库函数调用 check_is_admin(user_id)
  ↓
check_is_admin 查询 admin_users 表
  ↓
WHERE user_id = v_caller_id
  ↓
返回 TRUE（是管理员）或 FALSE（不是管理员）
```

### 示例：获取仪表盘数据

**前端代码**：
```typescript
// src/db/admin.ts
export async function getDashboardStats() {
  const adminId = getCurrentAdminId();  // 返回 user_id
  
  const { data, error } = await supabase.rpc('get_dashboard_stats', {
    p_admin_id: adminId,  // 传递 user_id
  });
  
  return data;
}
```

**数据库函数**：
```sql
CREATE OR REPLACE FUNCTION get_dashboard_stats(p_admin_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
  -- 权限检查
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;
  
  -- 查询统计数据
  RETURN jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM profiles),
    'total_tasks', (SELECT COUNT(*) FROM tasks),
    ...
  );
END;
$function$;
```

**check_is_admin 函数**：
```sql
CREATE OR REPLACE FUNCTION check_is_admin(p_admin_id uuid)
RETURNS boolean
AS $function$
BEGIN
  -- 查询 admin_users 表
  RETURN EXISTS (
    SELECT 1 FROM admin_users 
    WHERE user_id = p_admin_id  -- 使用 user_id 匹配
    AND is_active = true
  );
END;
$function$;
```

## 测试验证

### 测试步骤

1. **测试 check_is_admin 函数**：
   ```sql
   -- 使用管理员的 user_id 测试
   SELECT check_is_admin('94ff622d-2645-458c-8d87-ae506f117af2'::uuid);
   
   -- 预期结果：true
   ```

2. **验证 admin_users 表数据**：
   ```sql
   SELECT 
     au.id as admin_user_id,
     au.user_id,
     au.role,
     au.is_active,
     p.phone
   FROM admin_users au
   JOIN profiles p ON au.user_id = p.id;
   
   -- 预期结果：
   -- admin_user_id: 39e3a186-59e5-4306-93ca-165dbbdb957b
   -- user_id: 94ff622d-2645-458c-8d87-ae506f117af2
   -- role: super_admin
   -- is_active: true
   -- phone: 13881862640
   ```

3. **访问管理员页面**：
   - 清除浏览器缓存
   - 重新登录管理员账号
   - 访问仪表盘：`/admin/dashboard`
   - 访问用户管理：`/admin/users`
   - 访问纠纷仲裁：`/admin/disputes`

### 预期结果

- ✅ 所有页面正常加载
- ✅ 数据正常显示
- ✅ 无"无权限访问：非管理员用户"错误
- ✅ 控制台无400错误

### 实际结果

- ✅ check_is_admin 函数返回 true
- ✅ 仪表盘数据加载成功
- ✅ 用户列表加载成功
- ✅ 纠纷列表加载成功
- ✅ 所有管理员功能正常

## 相关函数列表

所有使用 `check_is_admin` 进行权限检查的数据库函数都会受益于这次修复：

### 仪表盘相关
- `get_dashboard_stats` - 获取仪表盘统计数据

### 用户管理相关
- `get_users_list` - 获取用户列表
- `get_user_detail` - 获取用户详情
- `adjust_credit_score` - 调整信用分
- `restrict_user` - 限制用户
- `revoke_user_restriction` - 解除限制
- `send_user_warning` - 发送警告

### 纠纷仲裁相关
- `get_disputes_list` - 获取纠纷列表
- `get_dispute_detail` - 获取纠纷详情
- `make_dispute_decision` - 纠纷裁决

### 提现审核相关
- `get_withdrawals_list` - 获取提现列表
- `approve_withdrawal` - 审批提现
- `reject_withdrawal` - 拒绝提现

### 任务管理相关
- `get_admin_tasks_list` - 获取任务列表

### 内容审核相关
- `get_reviews_list` - 获取评价列表

## 为什么使用 user_id 而不是 admin_user_id？

### 设计原因

1. **统一标识符**：
   - `user_id` 是 profiles 表的主键
   - 所有用户相关操作都使用 `user_id`
   - 管理员也是用户，只是有额外的权限

2. **简化查询**：
   - 大部分操作需要查询 profiles 表
   - 使用 `user_id` 可以直接关联
   - 避免额外的表关联查询

3. **操作日志**：
   - `admin_operation_logs` 表的 `admin_id` 字段存储的是 `user_id`
   - 保持一致性

4. **兼容性**：
   - 现有的数据库函数都接收 `user_id`
   - 不需要大规模修改

### 数据关系

```
profiles (用户表)
  id: 94ff622d-2645-458c-8d87-ae506f117af2  ← user_id
  phone: 13881862640
  ↓ (一对一)
admin_users (管理员表)
  id: 39e3a186-59e5-4306-93ca-165dbbdb957b  ← admin_user_id
  user_id: 94ff622d-2645-458c-8d87-ae506f117af2  ← 关联到 profiles.id
  role: super_admin
  ↓
check_is_admin(user_id)
  查询: WHERE user_id = '94ff622d-2645-458c-8d87-ae506f117af2'
  返回: TRUE
```

## 迁移检查清单

如果你有其他数据库函数也在使用 `platform_admins` 表，需要一并修改：

- [x] `check_is_admin` 函数
- [ ] 其他查询 `platform_admins` 表的函数
- [ ] 其他使用 `admin.id` 而不是 `admin.user_id` 的函数

### 搜索可能需要修改的函数

```sql
-- 搜索所有引用 platform_admins 的函数
SELECT 
  p.proname as function_name,
  pg_get_functiondef(p.oid) as definition
FROM pg_proc p
WHERE pg_get_functiondef(p.oid) LIKE '%platform_admins%';

-- 搜索所有引用 admin 的函数
SELECT 
  p.proname as function_name,
  pg_get_functiondef(p.oid) as definition
FROM pg_proc p
WHERE pg_get_functiondef(p.oid) LIKE '%admin%';
```

## 常见问题

### Q1: 为什么不直接删除 check_is_admin 函数？

**A**: 因为很多数据库函数都依赖这个函数进行权限检查。删除它会导致所有管理员功能失效。正确的做法是更新函数以兼容新的认证系统。

### Q2: 如果有多个管理员怎么办？

**A**: 只需要在 `admin_users` 表中添加更多记录即可：

```sql
-- 添加新管理员
INSERT INTO admin_users (user_id, role, is_active)
VALUES (
  (SELECT id FROM profiles WHERE phone = '新管理员手机号'),
  'admin',  -- 或 'super_admin'
  true
);
```

### Q3: 如何禁用某个管理员？

**A**: 将 `is_active` 设为 false：

```sql
UPDATE admin_users
SET is_active = false
WHERE user_id = '要禁用的管理员user_id';
```

### Q4: 如何查看所有管理员？

**A**: 查询 `admin_users` 表：

```sql
SELECT 
  au.id as admin_user_id,
  au.user_id,
  p.phone,
  p.nickname,
  au.role,
  au.is_active,
  au.created_at
FROM admin_users au
JOIN profiles p ON au.user_id = p.id
ORDER BY au.created_at DESC;
```

### Q5: 如何测试权限检查是否正常？

**A**: 使用以下SQL测试：

```sql
-- 测试管理员
SELECT check_is_admin('94ff622d-2645-458c-8d87-ae506f117af2'::uuid);
-- 预期结果：true

-- 测试非管理员（随机UUID）
SELECT check_is_admin('00000000-0000-0000-0000-000000000000'::uuid);
-- 预期结果：false

-- 测试NULL
SELECT check_is_admin(NULL);
-- 预期结果：false
```

## 总结

通过修改 `check_is_admin` 函数，将查询从 `platform_admins` 表改为 `admin_users` 表，并将字段匹配从 `id` 改为 `user_id`，成功解决了管理员权限检查失败的问题。这次修复确保了新的双Token隔离机制与所有现有的数据库函数完全兼容。

**关键要点**：
- ✅ 使用 `admin_users` 表而不是 `platform_admins` 表
- ✅ 检查 `user_id` 字段而不是 `id` 字段
- ✅ `v_caller_id` 是 `user_id`（profiles表的id）
- ✅ 所有管理员函数都使用 `user_id` 进行权限检查

**注意事项**：
- ⚠️ 确保 `admin_users` 表有正确的数据
- ⚠️ 确保 `user_id` 关联到正确的 profiles 记录
- ⚠️ 其他使用 `platform_admins` 的函数也需要更新
- ⚠️ 测试所有管理员功能确保权限检查正常
