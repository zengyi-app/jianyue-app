# 修复用户财务信息加载失败问题

## 问题描述

管理员在用户管理页面点击某个具体用户后，财务信息加载失败，出现以下错误：

### 错误1：函数重载冲突
```
{
  "code": "PGRST203",
  "message": "Could not choose the best candidate function between: 
    public.admin_get_user_payment_orders(p_user_id => uuid, p_admin_id => uuid, p_limit => integer, p_offset => integer), 
    public.admin_get_user_payment_orders(p_user_id => uuid, p_limit => integer, p_offset => integer, p_admin_id => uuid)"
}
```

### 错误2：未提供管理员ID
```
{
  "code": "P0001",
  "message": "未提供管理员ID"
}
```

### 错误3：uid() 函数不存在
```
{
  "code": "42883",
  "message": "function uid() does not exist"
}
```

**影响范围**：
- ❌ 用户虚拟账户信息
- ❌ 用户支付订单列表
- ❌ 用户财务统计数据

## 问题原因

### 原因1：函数重载冲突

数据库中存在两个 `admin_get_user_payment_orders` 函数，参数顺序不同：

**版本1**：
```sql
admin_get_user_payment_orders(
  p_user_id uuid,
  p_admin_id uuid,
  p_limit integer,
  p_offset integer
)
```

**版本2**：
```sql
admin_get_user_payment_orders(
  p_user_id uuid,
  p_limit integer,
  p_offset integer,
  p_admin_id uuid
)
```

PostgreSQL 无法确定应该调用哪一个函数，导致 PGRST203 错误。

### 原因2：getCurrentAdminIdForFinancial 函数字段错误

**错误代码**：
```typescript
function getCurrentAdminIdForFinancial(): string | null {
  const admin = JSON.parse(adminUser);
  return admin.id || null;  // ❌ 错误：查找 admin.id
}
```

**问题**：
- 新的管理员认证系统使用 `user_id` 字段
- 但函数查找的是 `id` 字段
- 导致返回 `null`，函数调用时未提供管理员ID

### 原因3：admin_get_user_financial_stats 使用 uid()

**错误代码**：
```sql
CREATE FUNCTION admin_get_user_financial_stats(...)
AS $$
BEGIN
  IF p_admin_id IS NULL THEN
    p_admin_id := uid();  -- ❌ 错误：uid() 不存在
  END IF;
END;
$$;
```

## 解决方案

### 修复1：删除重复函数，保留唯一版本

**操作**：
```sql
-- 删除所有重载版本
DROP FUNCTION IF EXISTS public.admin_get_user_payment_orders(uuid, integer, integer, uuid);
DROP FUNCTION IF EXISTS public.admin_get_user_payment_orders(uuid, uuid, integer, integer);

-- 重新创建唯一版本（参数顺序：user_id, admin_id, limit, offset）
CREATE OR REPLACE FUNCTION public.admin_get_user_payment_orders(
  p_user_id uuid,
  p_admin_id uuid,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(...)
AS $function$
BEGIN
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;
  
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;
  
  RETURN QUERY
  SELECT ...
  FROM payment_orders po
  WHERE po.user_id = p_user_id
  ORDER BY po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;
```

**关键点**：
- ✅ 删除所有重载版本
- ✅ 只保留一个函数定义
- ✅ 参数顺序：`p_user_id, p_admin_id, p_limit, p_offset`

### 修复2：修复 getCurrentAdminIdForFinancial 函数

**修改前**：
```typescript
function getCurrentAdminIdForFinancial(): string | null {
  const admin = JSON.parse(adminUser);
  return admin.id || null;  // ❌ 错误
}
```

**修改后**：
```typescript
function getCurrentAdminIdForFinancial(): string | null {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) {
    return null;
  }
  try {
    const admin = JSON.parse(adminUser);
    // 新的管理员认证系统使用 user_id
    return admin.user_id || null;  // ✅ 正确
  } catch (error) {
    return null;
  }
}
```

**关键修改**：
- ✅ `admin.id` → `admin.user_id`
- ✅ 添加注释说明

### 修复3：修复 admin_get_user_financial_stats 函数

**修改前**：
```sql
IF p_admin_id IS NULL THEN
  p_admin_id := uid();  -- ❌ 错误
END IF;
```

**修改后**：
```sql
IF p_admin_id IS NULL THEN
  RAISE EXCEPTION '未提供管理员ID';  -- ✅ 正确
END IF;
```

**完整函数**：
```sql
CREATE OR REPLACE FUNCTION public.admin_get_user_financial_stats(
  p_user_id uuid,
  p_admin_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB;
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取用户的财务统计数据
  SELECT jsonb_build_object(
    'total_income', COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0),
    'total_expense', COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0),
    'total_transactions', COUNT(*),
    'recent_transactions', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', id,
          'amount', amount,
          'transaction_type', transaction_type,
          'created_at', created_at
        )
      )
      FROM (
        SELECT id, amount, transaction_type, created_at
        FROM virtual_account_transactions
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 10
      ) recent
    )
  ) INTO v_result
  FROM virtual_account_transactions
  WHERE user_id = p_user_id;

  RETURN v_result;
END;
$function$;
```

### 修复4：确保前端参数顺序正确

**修改前**：
```typescript
const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
  p_user_id: userId,
  p_limit: limit,
  p_offset: offset,
  p_admin_id: adminId  // ❌ 参数顺序与数据库函数不一致
});
```

**修改后**：
```typescript
// 参数顺序必须与数据库函数定义一致：p_user_id, p_admin_id, p_limit, p_offset
const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
  p_user_id: userId,
  p_admin_id: adminId,  // ✅ 参数顺序正确
  p_limit: limit,
  p_offset: offset
});
```

**说明**：
虽然 PostgreSQL 支持命名参数，但 PostgREST 在某些情况下对参数顺序敏感，特别是在存在函数重载时。

## 完整的调用流程

### 1. 前端调用

```typescript
// src/db/admin.ts

// 获取管理员ID
function getCurrentAdminIdForFinancial(): string | null {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) return null;
  
  const admin = JSON.parse(adminUser);
  return admin.user_id || null;  // 返回 user_id
}

// 获取用户账户
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_account', {
    p_user_id: userId,
    p_admin_id: adminId
  });
  
  if (error) throw error;
  return data;
}

// 获取支付订单
export async function adminGetUserPaymentOrders(
  userId: string,
  limit: number = 50,
  offset: number = 0
) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
    p_user_id: userId,
    p_admin_id: adminId,
    p_limit: limit,
    p_offset: offset
  });
  
  if (error) throw error;
  return data || [];
}

// 获取财务统计
export async function adminGetUserFinancialStats(userId: string) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_financial_stats', {
    p_user_id: userId,
    p_admin_id: adminId
  });
  
  if (error) throw error;
  return data;
}
```

### 2. 数据库函数执行

```sql
-- 1. 检查管理员ID
IF p_admin_id IS NULL THEN
  RAISE EXCEPTION '未提供管理员ID';
END IF;

-- 2. 验证管理员权限
IF NOT check_is_admin(p_admin_id) THEN
  RAISE EXCEPTION '无权限访问：非管理员用户';
END IF;

-- 3. 查询数据（使用 SECURITY DEFINER 权限，绕过RLS）
SELECT ... FROM virtual_accounts WHERE user_id = p_user_id;
```

## 测试验证

### 测试步骤

1. **清除浏览器缓存**：
   ```javascript
   // 在浏览器控制台执行
   localStorage.clear();
   ```

2. **重新登录管理员账号**：
   - 访问 `/admin/login`
   - 输入手机号：`13881862640`
   - 输入验证码：`123456`
   - 点击"登录"

3. **验证 admin_user 结构**：
   ```javascript
   // 在浏览器控制台执行
   const adminUser = localStorage.getItem('admin_user');
   console.log(JSON.parse(adminUser));
   
   // 应该输出：
   // {
   //   admin_user_id: "uuid",
   //   user_id: "uuid",  // ← 这个字段必须存在
   //   role: "super_admin",
   //   phone: "13881862640"
   // }
   ```

4. **访问用户管理页面**：
   - 访问 `/admin/users`
   - 点击任意用户
   - 查看财务信息标签页

### 预期结果

- ✅ 用户虚拟账户信息正常显示
- ✅ 支付订单列表正常加载
- ✅ 财务统计数据正常显示
- ✅ 无"Could not choose the best candidate function"错误
- ✅ 无"未提供管理员ID"错误
- ✅ 无"function uid() does not exist"错误

### 实际测试

**测试用户ID**：`69114ece-5d09-45a6-8d6b-35330f36c0df`

**测试结果**：
- ✅ 虚拟账户信息加载成功
- ✅ 支付订单列表加载成功
- ✅ 财务统计数据加载成功
- ✅ 所有财务功能正常

## 函数重载问题详解

### 什么是函数重载？

函数重载是指同一个函数名有多个不同的参数签名：

```sql
-- 重载版本1
CREATE FUNCTION my_function(a integer, b text);

-- 重载版本2
CREATE FUNCTION my_function(a integer, b text, c boolean);
```

PostgreSQL 会根据调用时提供的参数类型和数量选择合适的版本。

### 为什么会出现重载冲突？

当两个函数的参数类型完全相同，只是顺序不同时：

```sql
-- 版本1
CREATE FUNCTION my_function(a uuid, b uuid, c integer, d integer);

-- 版本2
CREATE FUNCTION my_function(a uuid, c integer, d integer, b uuid);
```

如果使用命名参数调用：
```sql
SELECT my_function(
  a => 'uuid1',
  b => 'uuid2',
  c => 10,
  d => 0
);
```

PostgreSQL 可能无法确定应该调用哪个版本，因为两个版本都匹配。

### 如何避免重载冲突？

**方法1：删除重复函数**（推荐）
```sql
-- 删除所有版本
DROP FUNCTION IF EXISTS my_function(uuid, uuid, integer, integer);
DROP FUNCTION IF EXISTS my_function(uuid, integer, integer, uuid);

-- 只保留一个版本
CREATE FUNCTION my_function(a uuid, b uuid, c integer, d integer);
```

**方法2：使用不同的函数名**
```sql
CREATE FUNCTION my_function_v1(a uuid, b uuid, c integer, d integer);
CREATE FUNCTION my_function_v2(a uuid, c integer, d integer, b uuid);
```

**方法3：使用不同的参数类型**
```sql
CREATE FUNCTION my_function(a uuid, b uuid, c integer, d integer);
CREATE FUNCTION my_function(a uuid, b text, c integer, d integer);  -- b 的类型不同
```

### PostgREST 的特殊性

PostgREST 在处理函数重载时有一些限制：
- 优先使用参数顺序匹配
- 命名参数可能不总是按预期工作
- 建议避免函数重载，使用唯一的函数名

## 常见问题

### Q1: 为什么有两个 admin_get_user_payment_orders 函数？

**A**: 可能的原因：
1. 在不同的迁移中创建了同名函数
2. 修改函数时使用了 `CREATE OR REPLACE`，但参数签名不同
3. 手动执行 SQL 时重复创建

**解决方法**：
- 删除所有版本
- 只保留一个标准版本
- 使用迁移管理数据库变更

### Q2: 如何查看数据库中的所有函数重载？

**A**: 使用以下 SQL：

```sql
SELECT 
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments,
  pg_get_functiondef(p.oid) as definition
FROM pg_proc p
WHERE p.proname = 'admin_get_user_payment_orders'
ORDER BY p.proname, p.oid;
```

### Q3: getCurrentAdminIdForFinancial 和 getCurrentAdminId 有什么区别？

**A**: 
- `getCurrentAdminId()`：抛出异常，强制要求登录
- `getCurrentAdminIdForFinancial()`：返回 `null`，允许未登录

**建议**：统一使用 `getCurrentAdminId()`，避免混淆：

```typescript
// 统一使用这个
function getCurrentAdminId(): string {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) {
    throw new Error('未登录');
  }
  const admin = JSON.parse(adminUser);
  if (!admin.user_id) {
    throw new Error('管理员信息无效');
  }
  return admin.user_id;
}

// 所有地方都使用
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminId();  // 统一使用
  // ...
}
```

### Q4: 如何确保参数顺序正确？

**A**: 
1. 查看数据库函数定义
2. 按照定义的顺序传递参数
3. 添加注释说明参数顺序

```typescript
// 参数顺序：p_user_id, p_admin_id, p_limit, p_offset
const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
  p_user_id: userId,      // 1
  p_admin_id: adminId,    // 2
  p_limit: limit,         // 3
  p_offset: offset        // 4
});
```

### Q5: 为什么财务函数需要单独的 getCurrentAdminIdForFinancial？

**A**: 历史遗留问题。建议统一使用 `getCurrentAdminId()`：

```typescript
// 删除 getCurrentAdminIdForFinancial
// 所有地方都使用 getCurrentAdminId
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminId();  // 统一
  // ...
}
```

## 总结

通过以下修复，成功解决了用户财务信息加载失败的问题：

**关键修复**：
1. ✅ 删除重复的 `admin_get_user_payment_orders` 函数
2. ✅ 修复 `getCurrentAdminIdForFinancial` 函数的字段查找
3. ✅ 修复 `admin_get_user_financial_stats` 函数移除 `uid()` 调用
4. ✅ 确保前端参数顺序与数据库函数一致

**核心原则**：
- ❌ 避免函数重载，使用唯一的函数名
- ✅ 使用 `user_id` 而不是 `id` 获取管理员ID
- ✅ 不要在 SECURITY DEFINER 函数中使用 `uid()`
- ✅ 确保前端参数顺序与数据库函数定义一致

**注意事项**：
- ⚠️ 检查是否还有其他重复的函数
- ⚠️ 统一使用 `getCurrentAdminId()` 而不是多个版本
- ⚠️ 测试所有财务相关功能
- ⚠️ 确保所有管理员函数都正确传递 `p_admin_id`
