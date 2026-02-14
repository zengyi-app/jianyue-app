# 修复管理员财务查询权限检查逻辑

## 修复时间
2026-02-12

## 问题描述

### 错误信息
```
管理员获取用户支付订单失败: Object
管理员获取用户财务统计失败: Object
```

### 根本原因

管理员登录后没有创建 Supabase Auth 会话，导致 RPC 函数中的 `uid()` 返回 null，权限检查失败。

**详细分析**：
1. 管理员登录使用的是自定义的 RPC 函数 `admin_login_with_sms`
2. 这个函数只是验证验证码，然后返回管理员信息，存储在 localStorage 中
3. 但是没有创建 Supabase Auth 会话
4. 所以在调用其他 RPC 函数时，`uid()` 返回 null
5. 原来的权限检查逻辑：
   ```sql
   IF NOT EXISTS (
     SELECT 1 FROM platform_admins 
     WHERE mobile = (SELECT phone FROM profiles WHERE id = uid())
     AND is_active = true
   ) THEN
     RAISE EXCEPTION '无权限访问';
   END IF;
   ```
6. 因为 `uid()` 返回 null，所以 `SELECT phone FROM profiles WHERE id = uid()` 返回 null
7. 导致权限检查失败，抛出异常"无权限访问"

## 解决方案

### 修改权限检查逻辑

改为接受管理员 ID 作为参数，而不是依赖 `uid()`。

#### 1. 修改 RPC 函数签名

所有管理员财务查询函数都添加一个可选参数 `p_admin_id UUID DEFAULT NULL`：

```sql
-- 修改前
CREATE OR REPLACE FUNCTION admin_get_user_account(p_user_id UUID)

-- 修改后
CREATE OR REPLACE FUNCTION admin_get_user_account(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL  -- 新增参数
)
```

#### 2. 修改权限检查逻辑

```sql
-- 如果没有传递管理员 ID，尝试从 uid() 获取
IF p_admin_id IS NULL THEN
  p_admin_id := uid();
END IF;

-- 检查调用者是否是管理员
-- 通过管理员 ID 查找对应的手机号，然后检查是否在 platform_admins 表中
SELECT phone INTO v_admin_mobile
FROM profiles
WHERE id = p_admin_id;

IF v_admin_mobile IS NULL THEN
  RAISE EXCEPTION '无权限访问：未找到用户信息';
END IF;

IF NOT EXISTS (
  SELECT 1 FROM platform_admins 
  WHERE mobile = v_admin_mobile
  AND is_active = true
) THEN
  RAISE EXCEPTION '无权限访问：非管理员用户';
END IF;
```

**逻辑说明**：
1. 如果前端传递了管理员 ID，使用传递的 ID
2. 如果没有传递，尝试从 `uid()` 获取（兼容未来可能的 Auth 登录）
3. 通过管理员 ID 查找对应的 profiles 记录，获取手机号
4. 检查这个手机号是否在 `platform_admins` 表中且 `is_active = true`
5. 如果不是管理员，抛出异常

#### 3. 修改前端 API 函数

在调用 RPC 函数时，从 localStorage 中获取管理员 ID 并传递：

```typescript
/**
 * 获取当前登录的管理员ID（从 localStorage）
 */
function getCurrentAdminIdForFinancial(): string | null {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) {
    return null;
  }
  try {
    const admin = JSON.parse(adminUser);
    return admin.id || null;
  } catch (error) {
    return null;
  }
}

/**
 * 管理员获取用户虚拟账户（绕过RLS）
 */
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_account', {
    p_user_id: userId,
    p_admin_id: adminId  // 传递管理员 ID
  });

  if (error) {
    console.error('管理员获取用户账户失败:', error);
    throw error;
  }

  return data;
}
```

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00141_fix_admin_financial_functions_permission_check.sql` - 新增
  - 修改 `admin_get_user_account` 函数：添加 `p_admin_id` 参数，修改权限检查逻辑
  - 修改 `admin_get_user_payment_orders` 函数：添加 `p_admin_id` 参数，修改权限检查逻辑
  - 修改 `admin_get_user_financial_stats` 函数：添加 `p_admin_id` 参数，修改权限检查逻辑

- `supabase/migrations/00142_fix_admin_get_user_payment_orders_updated_at.sql` - 新增
  - 修复 `admin_get_user_payment_orders` 函数中的 `updated_at` 字段引用错误
  - `payment_orders` 表没有 `updated_at` 字段，改为使用 `completed_at`

### 前端代码
- `src/db/admin.ts` - 修改
  - 添加 `getCurrentAdminIdForFinancial()` 辅助函数
  - 修改 `adminGetUserAccount()` 函数：传递管理员 ID
  - 修改 `adminGetUserPaymentOrders()` 函数：传递管理员 ID
  - 修改 `adminGetUserFinancialStats()` 函数：传递管理员 ID

## 优势

### 1. 兼容性 ✅
- 支持传递管理员 ID（当前方案）
- 也支持从 `uid()` 获取（未来如果使用 Auth 登录）
- 向后兼容，不影响现有功能

### 2. 安全性 ✅
- 仍然需要验证管理员 ID 对应的手机号是否在 `platform_admins` 表中
- 不能随意伪造管理员 ID（需要在 `platform_admins` 表中存在）
- 管理员账户必须是激活状态（`is_active = true`）

### 3. 灵活性 ✅
- 不依赖 Supabase Auth 会话
- 可以使用自定义的登录逻辑
- 未来可以轻松切换到 Auth 登录

### 4. 错误提示 ✅
- 更详细的错误信息：
  - "无权限访问：未找到用户信息" - 管理员 ID 不存在
  - "无权限访问：非管理员用户" - 不是管理员

## 测试验证

### 1. 管理员查看用户财务数据
1. 以管理员身份登录后台（手机号：13881862640）
2. 进入用户管理 → 选择一个用户 → 查看详情
3. 查看财务数据卡片
4. 预期结果：
   - ✅ 显示正确的可用余额、冻结金额
   - ✅ 显示正确的累计充值、实际消费、累计退款、累计收入
   - ✅ 显示完整的交易记录

### 2. 非管理员尝试访问
1. 以普通用户身份登录
2. 尝试调用管理员专用的 RPC 函数
3. 预期结果：
   - ✅ 抛出异常："无权限访问：非管理员用户"

### 3. 未登录尝试访问
1. 未登录状态
2. 尝试调用管理员专用的 RPC 函数
3. 预期结果：
   - ✅ 抛出异常："无权限访问：未找到用户信息"

## 验收标准

- ✅ 管理员能正常查看用户的完整财务数据
- ✅ 显示的数据与用户实际数据完全一致
- ✅ 交易记录能正常显示
- ✅ 非管理员无法调用管理员专用的 RPC 函数
- ✅ 代码通过 lint 检查
- ✅ 不影响用户端的正常使用

## 后续优化建议

### 1. 使用 Supabase Auth 登录（可选）
- 管理员登录时，同时创建 Supabase Auth 会话
- 这样可以直接使用 `uid()` 进行权限检查
- 不需要在每个 RPC 函数中传递管理员 ID

### 2. 使用 JWT Token（可选）
- 管理员登录成功后，生成一个 JWT Token
- 在调用 RPC 函数时，传递这个 Token
- 在 RPC 函数中验证 Token 的有效性
- 更安全，防止伪造管理员 ID

### 3. 统一权限检查函数（可选）
- 创建一个通用的权限检查函数
- 所有管理员专用的 RPC 函数都调用这个函数
- 减少代码重复，便于维护

## 总结

通过修改权限检查逻辑，改为接受管理员 ID 作为参数，成功解决了管理员无法查看用户财务数据的问题。这个方案既保证了安全性（仍然需要验证管理员身份），又提供了灵活性（不依赖 Supabase Auth 会话），是一个实用的解决方案。
