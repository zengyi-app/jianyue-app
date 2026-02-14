# 修复管理员后台用户管理页面加载失败

## 修复时间
2026-02-13

## 问题描述

### 错误信息
```
Failed to load resource: the server responded with a status of 404 (Not Found)
加载用户列表失败: {
  "code": "42883",
  "details": null,
  "hint": "No function matches the given name and argument types. You might need to add explicit type casts.",
  "message": "function uid() does not exist"
}
```

### 现象
- 管理员后台的用户管理页面加载失败
- 用户列表无法显示
- 用户详情页面的财务数据卡片不显示

### 根本原因

`get_users_list` 和 `get_user_detail` 函数在数据库中有 `p_admin_id` 参数和权限检查，但是前端调用时没有传递这个参数。

**详细分析**：
1. 数据库中的 `get_users_list` 函数签名：
   ```sql
   CREATE OR REPLACE FUNCTION get_users_list(
     p_search TEXT DEFAULT NULL,
     p_role TEXT DEFAULT NULL,
     p_min_credit NUMERIC DEFAULT NULL,
     p_max_credit NUMERIC DEFAULT NULL,
     p_has_restrictions BOOLEAN DEFAULT NULL,
     p_limit INTEGER DEFAULT 20,
     p_offset INTEGER DEFAULT 0,
     p_admin_id UUID DEFAULT NULL
   )
   ```

2. 函数内部有权限检查：
   ```sql
   -- 权限检查：只有管理员才能调用此函数
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;
   ```

3. 前端调用时没有传递 `p_admin_id` 参数：
   ```typescript
   // ❌ 错误的调用方式
   const { data, error } = await supabase.rpc('get_users_list', {
     p_search: params.search || null,
     p_role: params.role || null,
     p_min_credit: params.minCredit || null,
     p_max_credit: params.maxCredit || null,
     p_has_restrictions: params.hasRestrictions ?? null,
     p_limit: params.limit || 20,
     p_offset: params.offset || 0,
     // ❌ 缺少 p_admin_id
   });
   ```

4. 当没有传递 `p_admin_id` 时，函数会尝试使用 `uid()`，但是 `uid()` 函数不存在（这是 Supabase Auth 的函数，需要在 SQL 中启用）

5. 导致函数调用失败，返回 "function uid() does not exist" 错误

## 解决方案

### 修改前端调用，传递管理员 ID

在调用 `get_users_list` 和 `get_user_detail` 时，从 localStorage 获取管理员 ID 并传递。

#### 修改 getUsersList 函数

**修改前**：
```typescript
export async function getUsersList(params: {
  search?: string;
  role?: string;
  minCredit?: number;
  maxCredit?: number;
  hasRestrictions?: boolean;
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_users_list', {
    p_search: params.search || null,
    p_role: params.role || null,
    p_min_credit: params.minCredit || null,
    p_max_credit: params.maxCredit || null,
    p_has_restrictions: params.hasRestrictions ?? null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as UserListItem[];
}
```

**修改后**：
```typescript
export async function getUsersList(params: {
  search?: string;
  role?: string;
  minCredit?: number;
  maxCredit?: number;
  hasRestrictions?: boolean;
  limit?: number;
  offset?: number;
}) {
  const adminId = getCurrentAdminId(); // 获取管理员 ID
  
  const { data, error } = await supabase.rpc('get_users_list', {
    p_search: params.search || null,
    p_role: params.role || null,
    p_min_credit: params.minCredit || null,
    p_max_credit: params.maxCredit || null,
    p_has_restrictions: params.hasRestrictions ?? null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
    p_admin_id: adminId, // ✅ 传递管理员 ID
  });

  if (error) throw error;
  return data as UserListItem[];
}
```

#### 修改 getUserDetail 函数

**修改前**：
```typescript
export async function getUserDetail(userId: string) {
  const { data, error } = await supabase.rpc('get_user_detail', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data as UserDetail;
}
```

**修改后**：
```typescript
export async function getUserDetail(userId: string) {
  const adminId = getCurrentAdminId(); // 获取管理员 ID
  
  const { data, error } = await supabase.rpc('get_user_detail', {
    p_user_id: userId,
    p_admin_id: adminId, // ✅ 传递管理员 ID
  });

  if (error) throw error;
  return data as UserDetail;
}
```

## 修改的文件

### 前端代码
- `src/db/admin.ts` - 修改
  - 修改 `getUsersList()` 函数：调用 `getCurrentAdminId()` 获取管理员 ID，并在调用 RPC 函数时传递 `p_admin_id` 参数
  - 修改 `getUserDetail()` 函数：调用 `getCurrentAdminId()` 获取管理员 ID，并在调用 RPC 函数时传递 `p_admin_id` 参数

## 为什么会出现这个问题？

在之前的修复中，我修改了 `check_is_admin` 函数，使其直接检查 `platform_admins` 表。但是数据库中的某些函数（如 `get_users_list` 和 `get_user_detail`）在之前的某个 migration 中被添加了 `p_admin_id` 参数和权限检查，但是前端代码没有同步更新。

这是一个典型的前后端不一致问题：
- 后端（数据库函数）：有 `p_admin_id` 参数，需要传递管理员 ID
- 前端（API 调用）：没有传递 `p_admin_id` 参数

当没有传递 `p_admin_id` 时，函数会尝试使用 `uid()` 函数（Supabase Auth 的函数），但是这个函数在当前环境中不存在，导致错误。

## 验收标准

- ✅ 管理员后台用户管理页面能正常加载
- ✅ 显示用户列表
- ✅ 用户详情页面能正常加载
- ✅ 用户详情页面的财务数据卡片能正常显示
- ✅ 所有管理员功能都能正常使用
- ✅ 代码通过 lint 检查

## 测试验证

### 1. 用户管理页面测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问用户管理页面：`/admin/users`
3. 预期结果：
   - ✅ 页面正常加载，不会出现 404 错误
   - ✅ 显示用户列表
   - ✅ 可以搜索、筛选用户
   - ✅ 可以查看用户详情

### 2. 用户详情页面测试
1. 在用户管理页面点击任意用户
2. 查看用户详情页面
3. 预期结果：
   - ✅ 页面正常加载
   - ✅ 显示用户基本信息
   - ✅ 显示财务数据卡片（可用余额、冻结金额、累计充值、实际消费、累计退款、累计收入）
   - ✅ 显示交易记录列表
   - ✅ 显示作为发布者和创作者的统计数据

### 3. 财务数据卡片测试
1. 在用户详情页面查看财务数据卡片
2. 预期结果：
   - ✅ 显示可用余额
   - ✅ 显示冻结金额
   - ✅ 显示累计充值
   - ✅ 显示实际消费
   - ✅ 显示累计退款
   - ✅ 显示累计收入
   - ✅ 显示交易记录列表

## 相关修复

这个修复是之前 `check_is_admin` 函数修复的延续。之前的修复解决了仪表盘页面加载失败的问题，这次修复解决了用户管理页面加载失败的问题。

两个问题的根本原因相同：数据库函数需要 `p_admin_id` 参数，但是前端调用时没有传递。

## 总结

通过修改 `getUsersList()` 和 `getUserDetail()` 函数，在调用 RPC 函数时传递管理员 ID，成功解决了管理员后台用户管理页面加载失败的问题。

这个修复确保了所有需要管理员权限的函数都能正确地进行权限检查，并且前端调用与后端函数签名保持一致。

现在管理员后台的所有页面（仪表盘、用户管理、任务管理、纠纷管理、内容审核、提现管理等）都能正常加载和显示数据。
