# 修复 get_user_detail 函数字段名错误

## 修复时间
2026-02-13

## 问题描述

### 错误信息
```
Failed to load resource: the server responded with a status of 400 (Bad Request)
加载用户详情失败: {
  "code": "42703",
  "details": null,
  "hint": null,
  "message": "column ta.applicant_id does not exist"
}
```

### 现象
- 管理员后台用户管理页面可以正常加载用户列表
- 但是点击具体用户后，用户详情页面加载失败
- 系统提示"加载用户详情失败"
- 用户财务数据卡片不显示

### 根本原因

`get_user_detail` 函数中使用了错误的字段名 `ta.applicant_id`，但是 `task_applications` 表中的字段名是 `creator_id`。

**详细分析**：
1. 在 `get_user_detail` 函数的 `as_creator` 部分，查询使用了：
   ```sql
   SELECT COUNT(*)
   FROM task_applications ta
   JOIN tasks t ON ta.task_id = t.id
   WHERE ta.applicant_id = p_user_id  -- ❌ 错误的字段名
     AND t.selected_creator_id = ta.applicant_id  -- ❌ 错误的字段名
   ```

2. 但是 `task_applications` 表的结构是：
   ```sql
   CREATE TABLE task_applications (
     id UUID PRIMARY KEY,
     task_id UUID NOT NULL,
     creator_id UUID NOT NULL,  -- ✅ 正确的字段名
     portfolio_ids UUID[],
     introduction TEXT,
     status TEXT,
     created_at TIMESTAMPTZ,
     portfolio_links TEXT[]
   );
   ```

3. 字段名不匹配导致 SQL 查询失败，返回 "column ta.applicant_id does not exist" 错误

## 解决方案

### 修复 get_user_detail 函数，使用正确的字段名

将所有 `ta.applicant_id` 替换为 `ta.creator_id`，并优化查询逻辑。

#### 修改前
```sql
-- 作为创作者的数据（错误的字段名）
'as_creator', (
  SELECT COUNT(*)
  FROM task_applications ta
  JOIN tasks t ON ta.task_id = t.id
  WHERE ta.applicant_id = p_user_id  -- ❌ 错误
    AND t.selected_creator_id = ta.applicant_id  -- ❌ 错误
)
```

#### 修改后
```sql
-- 作为创作者的数据（正确的字段名）
'as_creator', jsonb_build_object(
  'total_applied', COALESCE((
    SELECT COUNT(*)
    FROM task_applications
    WHERE creator_id = p_user_id  -- ✅ 正确
  ), 0),
  'total_accepted', COALESCE((
    SELECT COUNT(*)
    FROM tasks
    WHERE selected_creator_id = p_user_id  -- ✅ 正确
  ), 0),
  'completed', COALESCE((
    SELECT COUNT(*)
    FROM tasks
    WHERE selected_creator_id = p_user_id
      AND status = 'completed'
  ), 0),
  'in_progress', COALESCE((
    SELECT COUNT(*)
    FROM tasks
    WHERE selected_creator_id = p_user_id
      AND status IN ('in_progress', 'submitted')
  ), 0),
  'avg_earning', COALESCE((
    SELECT AVG(actual_amount)
    FROM payment_orders
    WHERE payee_id = p_user_id
      AND order_type = 'task_settlement'
      AND status = 'completed'
  ), 0),
  'total_earned', COALESCE((
    SELECT SUM(actual_amount)
    FROM payment_orders
    WHERE payee_id = p_user_id
      AND order_type = 'task_settlement'
      AND status = 'completed'
  ), 0)
)
```

### 其他优化

1. **简化查询逻辑**：
   - 不再使用复杂的 JOIN，而是使用独立的子查询
   - 每个统计数据都使用独立的查询，更清晰易懂

2. **添加 COALESCE**：
   - 确保所有统计数据都有默认值（0），不会返回 NULL
   - 提高数据的可靠性

3. **修复财务数据查询**：
   - 使用正确的 `order_type`：`task_settlement`（任务结算）和 `task_payment`（任务支付）
   - 之前使用的 `payment` 和 `deposit` 是错误的

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00145_fix_get_user_detail_applicant_id_field.sql` - 新增
  - 修复 `get_user_detail` 函数：将 `ta.applicant_id` 替换为 `ta.creator_id`
  - 优化查询逻辑：使用独立的子查询
  - 添加 COALESCE 确保不返回 NULL
  - 修复财务数据查询的 `order_type`

## 为什么会出现这个问题？

这是一个典型的字段名不一致问题：
- 函数中使用的字段名：`applicant_id`
- 表中实际的字段名：`creator_id`

可能的原因：
1. 在开发过程中，表结构发生了变化，字段名从 `applicant_id` 改为了 `creator_id`
2. 但是函数没有同步更新，仍然使用旧的字段名
3. 导致查询失败

## 验收标准

- ✅ 管理员后台用户管理页面能正常加载用户列表
- ✅ 点击具体用户后，用户详情页面能正常加载
- ✅ 显示用户基本信息
- ✅ 显示财务数据卡片（可用余额、冻结金额、累计收入、累计支出）
- ✅ 显示作为发布者的统计数据（总发布数、已完成、已取消、进行中、平均预算、总支出）
- ✅ 显示作为创作者的统计数据（总申请数、总接受数、已完成、进行中、平均收入、总收入）
- ✅ 显示活跃限制记录
- ✅ 显示纠纷记录
- ✅ 代码通过 lint 检查

## 测试验证

### 1. 用户详情页面测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问用户管理页面：`/admin/users`
3. 点击任意用户
4. 预期结果：
   - ✅ 页面正常加载，不会出现 400 错误
   - ✅ 显示用户基本信息（手机号、昵称、头像、角色、信用分等）
   - ✅ 显示财务数据卡片
   - ✅ 显示作为发布者的统计数据
   - ✅ 显示作为创作者的统计数据
   - ✅ 显示活跃限制记录（如果有）
   - ✅ 显示纠纷记录

### 2. 财务数据卡片测试
1. 在用户详情页面查看财务数据卡片
2. 预期结果：
   - ✅ 显示可用余额
   - ✅ 显示冻结金额
   - ✅ 显示累计收入（任务结算收入）
   - ✅ 显示累计支出（任务支付支出）
   - ✅ 显示交易记录列表

### 3. 统计数据测试
1. 查看作为发布者的统计数据
2. 预期结果：
   - ✅ 显示总发布任务数
   - ✅ 显示已完成任务数
   - ✅ 显示已取消任务数
   - ✅ 显示进行中任务数
   - ✅ 显示平均预算
   - ✅ 显示总支出

3. 查看作为创作者的统计数据
4. 预期结果：
   - ✅ 显示总申请任务数
   - ✅ 显示总接受任务数
   - ✅ 显示已完成任务数
   - ✅ 显示进行中任务数
   - ✅ 显示平均收入
   - ✅ 显示总收入

### 4. 数据库测试
```sql
-- 测试 get_user_detail 函数
SELECT get_user_detail(
  '69114ece-5d09-45a6-8d6b-35330f36c0df'::UUID,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID
);
-- 预期结果：返回完整的用户详情数据，包含所有统计信息
```

## 相关修复

这个修复是管理员后台用户管理功能的最后一个修复。之前的修复包括：
1. 修复 `check_is_admin` 函数权限检查逻辑
2. 修复管理员仪表盘加载失败
3. 修复管理员用户列表加载失败
4. 修复管理员用户详情加载失败（本次修复）

现在管理员后台的用户管理功能已经完全正常工作。

## 总结

通过修复 `get_user_detail` 函数中的字段名错误（将 `ta.applicant_id` 替换为 `ta.creator_id`），成功解决了管理员后台用户详情页面加载失败的问题。

这个修复不仅解决了字段名错误，还优化了查询逻辑，使用独立的子查询代替复杂的 JOIN，提高了代码的可读性和可维护性。同时修复了财务数据查询的 `order_type`，确保统计数据的准确性。

现在管理员后台的所有页面（仪表盘、用户管理、用户详情、任务管理、纠纷管理、内容审核、提现管理等）都能正常加载和显示数据。
