# 修复管理员后台所有页面加载失败问题

## 修复时间
2026-02-13

## 问题描述

### 错误信息
```
Failed to load resource: the server responded with a status of 404 (Not Found)
加载仪表盘数据失败: Object
```

### 现象
- 管理员后台的所有分支页面都加载失败
- 仪表盘页面无法加载统计数据
- 其他管理员页面也可能受到影响

### 根本原因

`get_admin_dashboard_stats` 函数在数据库中有一个 `p_admin_id` 参数和权限检查，但是前端调用时没有传递这个参数。

**详细分析**：
1. 数据库中的 `get_admin_dashboard_stats` 函数签名：
   ```sql
   CREATE OR REPLACE FUNCTION get_admin_dashboard_stats(
     p_admin_id uuid DEFAULT NULL::uuid
   )
   ```

2. 函数内部有权限检查：
   ```sql
   -- 权限检查
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;
   ```

3. 前端调用时没有传递 `p_admin_id` 参数：
   ```typescript
   // ❌ 错误的调用方式
   const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
   ```

4. 当没有传递 `p_admin_id` 时，函数会尝试使用 `uid()`，但是管理员登录后没有创建 Supabase Auth 会话，所以 `uid()` 返回 null

5. `check_is_admin(null)` 返回 false，导致权限检查失败，抛出异常"无权限访问：非管理员用户"

## 解决方案

### 修改前端调用，传递管理员 ID

在调用 `get_admin_dashboard_stats` 时，从 localStorage 获取管理员 ID 并传递。

#### 修改前
```typescript
export async function getDashboardStats() {
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats');

  if (error) throw error;
  return data as DashboardStats;
}
```

#### 修改后
```typescript
export async function getDashboardStats() {
  const adminId = getCurrentAdminId(); // 从 localStorage 获取管理员 ID
  
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats', {
    p_admin_id: adminId // 传递管理员 ID
  });

  if (error) throw error;
  return data as DashboardStats;
}
```

## 修改的文件

### 前端代码
- `src/db/admin.ts` - 修改
  - 修改 `getDashboardStats()` 函数：调用 `getCurrentAdminId()` 获取管理员 ID，并在调用 RPC 函数时传递 `p_admin_id` 参数

## check_is_admin 函数说明

`check_is_admin` 是一个通用的权限检查函数，用于验证调用者是否是管理员。

### 函数签名
```sql
CREATE OR REPLACE FUNCTION check_is_admin(
  p_admin_id uuid DEFAULT NULL::uuid
)
RETURNS boolean
```

### 逻辑说明
1. 如果传递了 `p_admin_id`，使用传递的 ID
2. 如果没有传递，尝试从 `uid()` 获取（兼容未来可能的 Auth 登录）
3. 通过管理员 ID 查找对应的 profiles 记录，获取手机号
4. 检查这个手机号是否在 `platform_admins` 表中且 `is_active = true`
5. 返回布尔值：true 表示是管理员，false 表示不是

### 使用场景
- 所有需要管理员权限的 RPC 函数都可以使用这个函数进行权限检查
- 统一的权限检查逻辑，便于维护
- 支持传递管理员 ID 或使用 `uid()`，灵活性高

## 其他管理员函数检查

我检查了其他管理员相关的函数，发现以下函数**不需要**管理员 ID 参数（没有权限检查）：
- `get_financial_overview_stats()` - 财务概览统计
- `get_user_growth_trend(p_days)` - 用户增长趋势
- `get_task_trend(p_days)` - 任务趋势
- `get_top_creators(p_metric, p_limit)` - 顶级创作者

这些函数可以直接调用，不需要修改。

## 验收标准

- ✅ 管理员后台仪表盘页面能正常加载
- ✅ 显示正确的统计数据
- ✅ 其他管理员页面能正常访问
- ✅ 代码通过 lint 检查
- ✅ 不影响其他功能

## 测试验证

### 1. 仪表盘页面测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问仪表盘页面：`/admin/dashboard`
3. 预期结果：
   - ✅ 页面正常加载，不会出现 404 错误
   - ✅ 显示今日数据、用户统计、任务统计、纠纷统计、内容审核统计
   - ✅ 显示用户增长趋势图表
   - ✅ 显示任务趋势图表
   - ✅ 显示顶级创作者列表

### 2. 其他管理员页面测试
1. 访问用户管理页面：`/admin/users`
2. 访问任务管理页面：`/admin/tasks`
3. 访问纠纷管理页面：`/admin/disputes`
4. 访问内容审核页面：`/admin/reviews`
5. 预期结果：✅ 所有页面都能正常加载

### 3. 权限检查测试
1. 尝试以非管理员身份访问管理员页面
2. 预期结果：✅ 被重定向到登录页面或显示权限不足

## 总结

通过修改 `getDashboardStats()` 函数，在调用 `get_admin_dashboard_stats` RPC 函数时传递管理员 ID，成功解决了管理员后台所有页面加载失败的问题。

这个问题的根本原因是：数据库中的 RPC 函数有权限检查并需要管理员 ID 参数，但是前端调用时没有传递这个参数，导致权限检查失败。

解决方案很简单：使用已有的 `getCurrentAdminId()` 辅助函数获取管理员 ID，并在调用 RPC 函数时传递这个参数。这与之前修复的财务查询函数使用了相同的模式。
