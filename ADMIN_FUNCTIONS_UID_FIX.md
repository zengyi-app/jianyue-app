# 修复管理员数据库函数中的多个错误

## 问题描述

管理员后台多个页面加载失败，出现以下错误：

### 1. 纠纷列表错误
```
{
  "code": "42703",
  "message": "column au.full_name does not exist"
}
```

### 2. 用户账户错误
```
{
  "code": "42883",
  "message": "function uid() does not exist",
  "hint": "No function matches the given name and argument types."
}
```

### 3. 支付订单错误
```
{
  "code": "42883",
  "message": "function uid() does not exist"
}
```

**影响范围**：
- ❌ 纠纷仲裁页面（/admin/disputes）
- ❌ 用户财务详情页面（/admin/users/:id/financial）
- ❌ 用户支付订单查询

## 问题原因

### 问题1：get_disputes_list 函数中的字段错误

**错误代码**：
```sql
LEFT JOIN admin_users au ON d.assigned_to = au.id
...
au.full_name  -- ❌ 错误：admin_users 表没有 full_name 字段
```

**问题**：
1. `admin_users` 表没有 `full_name` 字段
2. `admin_users.id` 是 admin_user_id，不是 user_id
3. 应该通过 `admin_users.user_id` 关联到 `profiles` 表获取昵称

### 问题2：admin_get_user_account 函数中的 uid() 错误

**错误代码**：
```sql
-- 如果没有传递管理员 ID，尝试从 uid() 获取
IF p_admin_id IS NULL THEN
  p_admin_id := uid();  -- ❌ 错误：uid() 函数不存在
END IF;
```

**问题**：
1. `uid()` 是 Supabase Auth 的函数，用于获取当前登录用户的 ID
2. 但在 SECURITY DEFINER 函数中，`uid()` 不可用
3. 管理员函数应该强制要求传递 `p_admin_id` 参数

### 问题3：admin_get_user_payment_orders 函数中的 uid() 错误

**错误代码**：
```sql
-- 同样的问题
IF p_admin_id IS NULL THEN
  p_admin_id := uid();  -- ❌ 错误：uid() 函数不存在
END IF;
```

## 解决方案

### 修复1：get_disputes_list 函数

**修改前**：
```sql
LEFT JOIN admin_users au ON d.assigned_to = au.id
...
au.full_name  -- ❌ 错误字段
```

**修改后**：
```sql
LEFT JOIN admin_users au ON d.assigned_to = au.user_id  -- ✅ 使用 user_id 关联
LEFT JOIN profiles p3 ON au.user_id = p3.id  -- ✅ 通过 admin_users 关联到 profiles
...
p3.nickname  -- ✅ 从 profiles 表获取昵称
```

**关键修改**：
1. ✅ `au.id` → `au.user_id`（正确的关联字段）
2. ✅ 添加 `profiles p3` 表关联
3. ✅ `au.full_name` → `p3.nickname`（正确的字段）

### 修复2：admin_get_user_account 函数

**修改前**：
```sql
IF p_admin_id IS NULL THEN
  p_admin_id := uid();  -- ❌ 错误
END IF;
```

**修改后**：
```sql
IF p_admin_id IS NULL THEN
  RAISE EXCEPTION '未提供管理员ID';  -- ✅ 强制要求传递参数
END IF;
```

**关键修改**：
1. ✅ 移除 `uid()` 调用
2. ✅ 强制要求传递 `p_admin_id` 参数
3. ✅ 如果未传递则抛出异常

### 修复3：admin_get_user_payment_orders 函数

**修改前**：
```sql
IF p_admin_id IS NULL THEN
  p_admin_id := uid();  -- ❌ 错误
END IF;
```

**修改后**：
```sql
IF p_admin_id IS NULL THEN
  RAISE EXCEPTION '未提供管理员ID';  -- ✅ 强制要求传递参数
END IF;
```

## 为什么不能使用 uid()？

### uid() 函数的作用

`uid()` 是 Supabase Auth 提供的函数，用于获取当前登录用户的 ID：

```sql
-- 在 RLS 策略中使用
CREATE POLICY "用户只能查看自己的数据"
ON tasks
FOR SELECT
USING (publisher_id = uid());

-- 在普通函数中使用
CREATE FUNCTION get_my_tasks()
RETURNS TABLE(...)
AS $$
BEGIN
  RETURN QUERY
  SELECT * FROM tasks
  WHERE publisher_id = uid();  -- ✅ 可以使用
END;
$$;
```

### 为什么管理员函数不能使用 uid()？

**原因1：SECURITY DEFINER**

管理员函数使用 `SECURITY DEFINER`，以函数所有者的权限执行，而不是调用者的权限：

```sql
CREATE FUNCTION admin_get_user_account(...)
SECURITY DEFINER  -- 以函数所有者权限执行
AS $$
BEGIN
  -- 此时 uid() 返回的是函数所有者的 ID，不是调用者的 ID
  -- 而且在某些情况下 uid() 可能返回 NULL 或不存在
END;
$$;
```

**原因2：新的认证系统**

在新的双Token隔离机制中：
- 管理员使用独立的 `admin_token`（JWT）
- 不是通过 Supabase Auth 登录
- `uid()` 无法获取管理员的 user_id

**原因3：明确的权限控制**

强制要求传递 `p_admin_id` 参数：
- ✅ 明确知道是谁在调用函数
- ✅ 便于记录操作日志
- ✅ 避免权限混乱

### 正确的调用方式

**前端代码**：
```typescript
// src/db/admin.ts
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminId();  // 获取管理员的 user_id
  
  const { data, error } = await supabase.rpc('admin_get_user_account', {
    p_user_id: userId,
    p_admin_id: adminId,  // ✅ 明确传递管理员 ID
  });
  
  return data;
}
```

**数据库函数**：
```sql
CREATE FUNCTION admin_get_user_account(
  p_user_id uuid,
  p_admin_id uuid DEFAULT NULL  -- 接收管理员 ID
)
AS $$
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;
  
  -- 检查权限
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;
  
  -- 执行操作
  ...
END;
$$;
```

## 数据关系说明

### disputes 表的 assigned_to 字段

**表结构**：
```sql
CREATE TABLE disputes (
  id UUID PRIMARY KEY,
  task_id UUID,
  assigned_to UUID,  -- 分配给哪个管理员（存储的是 user_id）
  ...
);
```

**关联关系**：
```
disputes.assigned_to (user_id)
  ↓
admin_users.user_id
  ↓
profiles.id
  ↓
profiles.nickname (管理员昵称)
```

**正确的查询**：
```sql
SELECT 
  d.id,
  d.assigned_to,
  p.nickname as assigned_to_name
FROM disputes d
LEFT JOIN admin_users au ON d.assigned_to = au.user_id  -- ✅ 使用 user_id
LEFT JOIN profiles p ON au.user_id = p.id  -- ✅ 关联到 profiles
```

**错误的查询**：
```sql
SELECT 
  d.id,
  d.assigned_to,
  au.full_name as assigned_to_name  -- ❌ full_name 不存在
FROM disputes d
LEFT JOIN admin_users au ON d.assigned_to = au.id  -- ❌ 应该用 user_id
```

## 测试验证

### 测试1：纠纷列表

**测试步骤**：
1. 登录管理员账号
2. 访问纠纷仲裁页面：`/admin/disputes`
3. 查看纠纷列表

**预期结果**：
- ✅ 纠纷列表正常加载
- ✅ 显示任务标题、发布者、创作者
- ✅ 显示分配的管理员昵称（如果有）
- ✅ 无"column au.full_name does not exist"错误

### 测试2：用户账户

**测试步骤**：
1. 登录管理员账号
2. 访问用户管理页面：`/admin/users`
3. 点击某个用户
4. 查看财务详情标签页

**预期结果**：
- ✅ 用户账户信息正常加载
- ✅ 显示余额、冻结金额
- ✅ 无"function uid() does not exist"错误

### 测试3：支付订单

**测试步骤**：
1. 在用户财务详情页面
2. 查看支付订单列表

**预期结果**：
- ✅ 支付订单列表正常加载
- ✅ 显示订单类型、金额、状态
- ✅ 无"function uid() does not exist"错误

## 相关函数列表

所有可能使用 `uid()` 的管理员函数都需要检查和修复：

### 已修复的函数
- [x] `get_disputes_list` - 纠纷列表
- [x] `admin_get_user_account` - 用户账户
- [x] `admin_get_user_payment_orders` - 支付订单

### 需要检查的函数
- [ ] 其他管理员函数是否也使用了 `uid()`
- [ ] 其他函数是否引用了不存在的字段

### 搜索可能需要修复的函数

```sql
-- 搜索所有使用 uid() 的函数
SELECT 
  p.proname as function_name,
  pg_get_functiondef(p.oid) as definition
FROM pg_proc p
WHERE pg_get_functiondef(p.oid) LIKE '%uid()%'
  AND p.proname LIKE '%admin%';

-- 搜索所有引用 full_name 的函数
SELECT 
  p.proname as function_name,
  pg_get_functiondef(p.oid) as definition
FROM pg_proc p
WHERE pg_get_functiondef(p.oid) LIKE '%full_name%';
```

## 常见问题

### Q1: 为什么 disputes.assigned_to 存储的是 user_id 而不是 admin_user_id？

**A**: 为了保持一致性：
- 所有用户相关的字段都使用 `user_id`（profiles 表的 id）
- 管理员也是用户，只是有额外的权限
- 使用 `user_id` 可以直接关联到 profiles 表
- 避免在多个表之间来回查询

### Q2: 如果我想在函数中获取当前登录的管理员 ID 怎么办？

**A**: 不要在函数中获取，而是在前端传递：

```typescript
// ✅ 正确：在前端获取并传递
const adminId = getCurrentAdminId();
await supabase.rpc('some_admin_function', {
  p_admin_id: adminId,
  ...
});

// ❌ 错误：在函数中获取
CREATE FUNCTION some_admin_function(...)
AS $$
BEGIN
  p_admin_id := uid();  -- 不要这样做
END;
$$;
```

### Q3: 为什么不使用 auth.uid() 而是 uid()？

**A**: 在 Supabase 中：
- `auth.uid()` 是完整的函数名
- `uid()` 是简写形式
- 两者在大多数情况下等价
- 但在 SECURITY DEFINER 函数中都不可用

### Q4: 如何确保所有管理员函数都正确传递了 admin_id？

**A**: 使用统一的模式：

```sql
CREATE FUNCTION admin_xxx(
  p_xxx uuid,
  p_admin_id uuid DEFAULT NULL  -- 总是添加这个参数
)
AS $$
BEGIN
  -- 总是先检查
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;
  
  -- 总是验证权限
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;
  
  -- 执行操作
  ...
END;
$$;
```

### Q5: 如何测试函数是否正确修复？

**A**: 使用 SQL 直接测试：

```sql
-- 测试 admin_get_user_account
SELECT admin_get_user_account(
  '用户的user_id'::uuid,
  '94ff622d-2645-458c-8d87-ae506f117af2'::uuid  -- 管理员的 user_id
);

-- 测试 get_disputes_list
SELECT * FROM get_disputes_list(NULL, NULL, 10, 0);

-- 测试 admin_get_user_payment_orders
SELECT * FROM admin_get_user_payment_orders(
  '用户的user_id'::uuid,
  '94ff622d-2645-458c-8d87-ae506f117af2'::uuid,
  20,
  0
);
```

## 总结

通过修复三个数据库函数中的错误，成功解决了管理员后台多个页面的数据加载失败问题：

**关键修复**：
1. ✅ `get_disputes_list`：修复字段名和表关联
   - `au.full_name` → `p3.nickname`
   - `au.id` → `au.user_id`
   - 添加 `profiles p3` 表关联

2. ✅ `admin_get_user_account`：移除 uid() 调用
   - 移除 `p_admin_id := uid()`
   - 强制要求传递 `p_admin_id` 参数

3. ✅ `admin_get_user_payment_orders`：移除 uid() 调用
   - 移除 `p_admin_id := uid()`
   - 强制要求传递 `p_admin_id` 参数

**核心原则**：
- ❌ 不要在 SECURITY DEFINER 函数中使用 `uid()`
- ✅ 总是明确传递 `p_admin_id` 参数
- ✅ 使用 `user_id` 而不是 `admin_user_id` 进行关联
- ✅ 从 `profiles` 表获取用户信息（包括管理员）

**注意事项**：
- ⚠️ 检查所有管理员函数是否使用了 `uid()`
- ⚠️ 检查所有函数是否引用了不存在的字段
- ⚠️ 确保前端代码正确传递 `p_admin_id` 参数
- ⚠️ 测试所有管理员功能确保正常工作
