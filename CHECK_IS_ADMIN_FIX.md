# 修复 check_is_admin 函数权限检查逻辑

## 修复时间
2026-02-13

## 问题描述

### 错误信息
```
Failed to load resource: the server responded with a status of 400 (Bad Request)
加载仪表盘数据失败: {
  "code": "P0001",
  "details": null,
  "hint": null,
  "message": "无权限访问：非管理员用户"
}
```

### 现象
- 管理员后台的所有页面都加载数据失败
- 仪表盘页面无法加载统计数据
- 用户财务数据页面无法加载
- 所有需要管理员权限的功能都无法使用

### 根本原因

`check_is_admin` 函数的权限检查逻辑有问题：它通过管理员 ID 查找 `profiles` 表获取手机号，然后检查这个手机号是否在 `platform_admins` 表中。但是管理员 ID 在 `profiles` 表中不存在，导致无法获取手机号，权限检查失败。

**详细分析**：
1. 管理员登录使用的是 `admin_login_with_sms` 函数，它返回的是 `platform_admins` 表中的记录
2. `platform_admins` 表是独立的管理员表，不依赖于 `profiles` 表
3. 管理员 ID 存储在 `platform_admins` 表中，但不在 `profiles` 表中
4. 旧的 `check_is_admin` 函数逻辑：
   ```sql
   -- 获取调用者的手机号
   SELECT p.phone INTO v_caller_phone
   FROM profiles p
   WHERE p.id = v_caller_id;
   
   -- 检查是否是管理员
   RETURN EXISTS (
     SELECT 1 FROM platform_admins 
     WHERE mobile = v_caller_phone
     AND is_active = true
   );
   ```
5. 因为管理员 ID 在 `profiles` 表中不存在，`v_caller_phone` 为 NULL，导致权限检查失败

### 为什么管理员 ID 不在 profiles 表中？

- `platform_admins` 表是独立的管理员表，设计上就是与普通用户分离的
- 管理员不需要在 `profiles` 表中有记录，因为他们不是普通用户
- 管理员登录后，只在 `platform_admins` 表中有记录
- 这是一个合理的设计，管理员和普通用户应该是分离的

## 解决方案

### 修改 check_is_admin 函数，直接检查 platform_admins 表

不再通过 `profiles` 表查找手机号，而是直接检查管理员 ID 是否在 `platform_admins` 表中。

#### 修改前
```sql
CREATE OR REPLACE FUNCTION check_is_admin(
  p_admin_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_caller_phone TEXT;
  v_caller_id UUID;
BEGIN
  -- 如果传递了管理员 ID，使用传递的 ID；否则使用 uid()
  IF p_admin_id IS NOT NULL THEN
    v_caller_id := p_admin_id;
  ELSE
    v_caller_id := uid();
  END IF;

  -- 如果没有调用者 ID，返回 false
  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- ❌ 通过 profiles 表获取手机号
  SELECT p.phone INTO v_caller_phone
  FROM profiles p
  WHERE p.id = v_caller_id;

  -- 如果找不到用户信息，返回 false
  IF v_caller_phone IS NULL THEN
    RETURN FALSE;
  END IF;

  -- ❌ 通过手机号检查是否是管理员
  RETURN EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE mobile = v_caller_phone
    AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### 修改后
```sql
CREATE OR REPLACE FUNCTION check_is_admin(
  p_admin_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  -- 如果传递了管理员 ID，使用传递的 ID；否则使用 uid()
  IF p_admin_id IS NOT NULL THEN
    v_caller_id := p_admin_id;
  ELSE
    v_caller_id := uid();
  END IF;

  -- 如果没有调用者 ID，返回 false
  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- ✅ 直接检查管理员 ID 是否在 platform_admins 表中
  RETURN EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE id = v_caller_id
    AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 修改管理员财务查询函数，使用 check_is_admin

之前创建的管理员财务查询函数（`admin_get_user_account`、`admin_get_user_payment_orders`、`admin_get_user_financial_stats`）使用了自己的权限检查逻辑（通过 profiles 表），现在统一改为使用 `check_is_admin` 函数。

#### 修改前
```sql
-- 获取调用者的手机号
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

#### 修改后
```sql
-- 检查调用者是否是管理员
IF NOT check_is_admin(p_admin_id) THEN
  RAISE EXCEPTION '无权限访问：非管理员用户';
END IF;
```

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00143_fix_check_is_admin_direct_check.sql` - 新增
  - 修改 `check_is_admin` 函数：直接检查 `platform_admins` 表，不再依赖 `profiles` 表

- `supabase/migrations/00144_fix_admin_financial_functions_use_check_is_admin.sql` - 新增
  - 修改 `admin_get_user_account` 函数：使用 `check_is_admin` 函数进行权限检查
  - 修改 `admin_get_user_payment_orders` 函数：使用 `check_is_admin` 函数进行权限检查
  - 修改 `admin_get_user_financial_stats` 函数：使用 `check_is_admin` 函数进行权限检查

## 优势

### 1. 简单性 ✅
- 不需要通过 `profiles` 表查找手机号
- 直接检查管理员 ID，逻辑更简单
- 减少了一次数据库查询

### 2. 正确性 ✅
- 管理员和普通用户分离，符合设计原则
- 不依赖 `profiles` 表，避免了管理员 ID 不存在的问题
- 权限检查更加准确

### 3. 性能 ✅
- 减少了一次 JOIN 查询
- 直接通过主键（ID）查询，性能更好
- 索引利用率更高

### 4. 一致性 ✅
- 所有管理员权限检查都使用 `check_is_admin` 函数
- 统一的权限检查逻辑，便于维护
- 避免了重复代码

## 验收标准

- ✅ 管理员后台仪表盘页面能正常加载
- ✅ 显示正确的统计数据
- ✅ 用户财务数据页面能正常加载
- ✅ 所有管理员功能都能正常使用
- ✅ 权限检查正确，非管理员无法访问
- ✅ 代码通过 lint 检查

## 测试验证

### 1. 仪表盘页面测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问仪表盘页面：`/admin/dashboard`
3. 预期结果：
   - ✅ 页面正常加载，不会出现 400 错误
   - ✅ 显示今日数据、用户统计、任务统计、纠纷统计、内容审核统计
   - ✅ 显示用户增长趋势图表
   - ✅ 显示任务趋势图表
   - ✅ 显示顶级创作者列表

### 2. 用户财务数据测试
1. 访问用户管理页面：`/admin/users`
2. 点击任意用户，查看用户详情
3. 查看用户财务数据
4. 预期结果：
   - ✅ 显示用户的可用余额、冻结金额
   - ✅ 显示累计充值、实际消费、累计退款、累计收入
   - ✅ 显示交易记录列表

### 3. 权限检查测试
1. 尝试以非管理员身份访问管理员页面
2. 预期结果：✅ 被重定向到登录页面或显示权限不足

### 4. 数据库测试
```sql
-- 测试 check_is_admin 函数
SELECT check_is_admin('4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID);
-- 预期结果：true

-- 测试 get_admin_dashboard_stats 函数
SELECT get_admin_dashboard_stats('4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID);
-- 预期结果：返回仪表盘统计数据

-- 测试 admin_get_user_account 函数
SELECT admin_get_user_account(
  '69114ece-5d09-45a6-8d6b-35330f36c0df'::UUID,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID
);
-- 预期结果：返回用户虚拟账户信息
```

## 总结

通过修改 `check_is_admin` 函数，直接检查管理员 ID 是否在 `platform_admins` 表中，而不是通过 `profiles` 表查找手机号，成功解决了管理员后台所有页面加载数据失败的问题。

这个修复不仅解决了当前的问题，还简化了权限检查逻辑，提高了性能，并且符合管理员和普通用户分离的设计原则。

所有使用 `check_is_admin` 函数的地方（包括 `get_admin_dashboard_stats`、`admin_get_user_account`、`admin_get_user_payment_orders`、`admin_get_user_financial_stats` 等）都会自动受益于这个修复。
