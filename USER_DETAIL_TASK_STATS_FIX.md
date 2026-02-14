# 修复用户详情页面任务统计逻辑并移除不准确的财务字段

## 修复时间
2026-02-13

## 问题描述

### 问题 1：任务数量统计不准确

用户 13800138001 作为发布者的任务统计：
- 发布任务数：11
- 已完成：6
- 已取消：4
- 进行中：0
- **问题**：6 + 4 + 0 = 10，但总数是 11，数量对不上

**根本原因**：
有一条任务的状态是 `arbitration_completed`（平台裁决完成），但是在统计"已完成"任务时，只统计了 `status = 'completed'` 的任务，没有包含 `arbitration_completed` 状态。

**实际数据**：
```sql
SELECT status, COUNT(*) FROM tasks WHERE publisher_id = '...' GROUP BY status;
-- 结果：
-- completed: 6
-- cancelled: 4
-- arbitration_completed: 1
-- 总数：11
```

### 问题 2：总支出字段不准确

用户详情页面显示：
- 总支出：¥8754.00
- 实际消费（财务数据卡片）：¥888.00

**根本原因**：
"总支出"字段统计的是所有已完成任务的预算总和（`SUM(budget) WHERE status = 'completed'`），但是：
1. 用户可能取消了任务并获得了退款
2. 这个数字不反映实际的资金流动
3. 财务数据卡片中的"实际消费"才是准确的，它排除了已退款的任务

**用户建议**：
- 取消"作为发布者"卡片中的"总支出"字段
- 取消"作为创作者"卡片中的"总收入"字段
- 因为财务数据卡片已经提供了准确的财务统计

## 解决方案

### 1. 修复任务统计逻辑

将 `arbitration_completed` 状态计入"已完成"任务统计。

#### 修改前
```sql
'completed', COALESCE((
  SELECT COUNT(*)
  FROM tasks
  WHERE publisher_id = p_user_id
    AND status = 'completed'  -- ❌ 只统计 completed
), 0)
```

#### 修改后
```sql
'completed', COALESCE((
  SELECT COUNT(*)
  FROM tasks
  WHERE publisher_id = p_user_id
    AND status IN ('completed', 'arbitration_completed')  -- ✅ 包含平台裁决完成
), 0)
```

### 2. 移除不准确的财务字段

从数据库函数和前端页面中移除 `total_spent` 和 `total_earned` 字段。

#### 修改前（数据库函数）
```sql
'as_publisher', jsonb_build_object(
  'total_published', ...,
  'completed', ...,
  'cancelled', ...,
  'in_progress', ...,
  'avg_budget', ...,
  'total_spent', COALESCE((  -- ❌ 不准确的总支出
    SELECT SUM(budget)
    FROM tasks
    WHERE publisher_id = p_user_id
      AND status = 'completed'
  ), 0)
)
```

#### 修改后（数据库函数）
```sql
'as_publisher', jsonb_build_object(
  'total_published', ...,
  'completed', ...,
  'cancelled', ...,
  'in_progress', ...,
  'avg_budget', ...
  -- ✅ 移除 total_spent 字段
)
```

#### 修改前（前端页面）
```tsx
<div className="grid grid-cols-3 gap-4">
  <div>
    <Label>发布任务数</Label>
    <p>{user.as_publisher.total_published}</p>
  </div>
  {/* ... 其他字段 ... */}
  <div>
    <Label>总支出</Label>  {/* ❌ 不准确 */}
    <p>¥{user.as_publisher.total_spent.toFixed(0)}</p>
  </div>
</div>
```

#### 修改后（前端页面）
```tsx
<div className="grid grid-cols-3 gap-4">
  <div>
    <Label>发布任务数</Label>
    <p>{user.as_publisher.total_published}</p>
  </div>
  {/* ... 其他字段 ... */}
  {/* ✅ 移除总支出字段 */}
</div>
```

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00147_fix_get_user_detail_task_stats.sql` - 新增
  - 修复 `get_user_detail` 函数的任务统计逻辑
  - 将 `arbitration_completed` 状态计入"已完成"任务
  - 移除 `total_spent` 字段（作为发布者）
  - 移除 `total_earned` 字段（作为创作者）

### 前端代码
- `src/db/admin.ts` - 修改
  - 更新 `UserDetail` 类型定义：移除 `as_publisher.total_spent` 和 `as_creator.total_earned` 字段

- `src/pages/admin/AdminUserDetailPage.tsx` - 修改
  - 移除"作为发布者"卡片中的"总支出"字段显示
  - 移除"作为创作者"卡片中的"总收入"字段显示
  - 保留其他统计字段（发布任务数、已完成、已取消、进行中、平均预算/收入）

## 为什么会出现这个问题？

### 1. 任务状态不完整

在设计任务统计逻辑时，没有考虑到 `arbitration_completed` 状态。这个状态是平台裁决后的任务完成状态，应该被计入"已完成"任务。

### 2. 财务统计逻辑错误

"总支出"和"总收入"字段使用了简单的求和逻辑，没有考虑到：
- 任务取消后的退款
- 实际的资金流动
- 平台佣金的扣除

这导致这些字段显示的数字与实际的财务数据不一致，容易造成误解。

### 3. 数据冗余

财务数据卡片已经提供了准确的财务统计（累计充值、实际消费、累计退款、累计收入），在任务统计卡片中再显示不准确的财务数据是多余的。

## 验收标准

- ✅ 任务数量统计准确：已完成 = 7（6 个 completed + 1 个 arbitration_completed）
- ✅ 任务总数正确：11 = 7（已完成）+ 4（已取消）+ 0（进行中）
- ✅ "作为发布者"卡片不再显示"总支出"字段
- ✅ "作为创作者"卡片不再显示"总收入"字段
- ✅ 财务数据卡片继续显示准确的财务统计
- ✅ 代码通过 lint 检查

## 测试验证

### 1. 数据库测试
```sql
-- 测试修复后的函数
SELECT get_user_detail(
  '69114ece-5d09-45a6-8d6b-35330f36c0df'::UUID,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID
);

-- 预期结果：
{
  "as_publisher": {
    "total_published": 11,
    "completed": 7,  -- 包含 arbitration_completed
    "cancelled": 4,
    "in_progress": 0,
    "avg_budget": 1290.55
    -- 没有 total_spent 字段
  },
  "as_creator": {
    "total_applied": 6,
    "total_accepted": 4,
    "completed": 3,
    "in_progress": 1,
    "avg_earning": 0
    -- 没有 total_earned 字段
  }
}
```

### 2. 管理员后台测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问用户管理页面：`/admin/users`
3. 点击用户 13800138001
4. 查看"作为发布者"卡片
5. 预期结果：
   - ✅ 发布任务数：11
   - ✅ 已完成：7
   - ✅ 已取消：4
   - ✅ 进行中：0
   - ✅ 平均预算：¥1291
   - ✅ 不显示"总支出"字段

6. 查看"作为创作者"卡片
7. 预期结果：
   - ✅ 申请任务数：6
   - ✅ 接单数：4
   - ✅ 已完成：3
   - ✅ 进行中：1
   - ✅ 平均收入：¥0
   - ✅ 不显示"总收入"字段

8. 查看财务数据卡片
9. 预期结果：
   - ✅ 可用余额：¥4112.00
   - ✅ 冻结金额：¥0.00
   - ✅ 累计充值：¥5000.00
   - ✅ 实际消费：¥888.00
   - ✅ 累计退款：¥3888.00
   - ✅ 累计收入：¥0.00

## 任务状态说明

我们的系统中，任务有以下状态：
- `published`：已发布（等待创作者申请）
- `in_progress`：进行中（创作者已被选中，正在制作）
- `submitted`：已提交（创作者提交了作品，等待发布者验收）
- `completed`：已完成（发布者验收通过，任务正常完成）
- `arbitration_completed`：平台裁决完成（发生纠纷后，平台裁决任务完成）
- `cancelled`：已取消（任务被取消）

在统计"已完成"任务时，应该包含 `completed` 和 `arbitration_completed` 两种状态。

## 相关修复

这个修复确保了：
1. 任务统计数据准确，包含所有完成状态的任务
2. 移除了不准确的财务字段，避免误导
3. 财务数据卡片提供准确的财务统计

## 总结

通过修复任务统计逻辑（将 `arbitration_completed` 计入已完成）和移除不准确的财务字段（`total_spent` 和 `total_earned`），成功解决了用户详情页面数据不准确的问题。

现在：
1. 任务数量统计准确：11 = 7（已完成）+ 4（已取消）+ 0（进行中）
2. 不再显示不准确的"总支出"和"总收入"字段
3. 财务数据卡片提供准确的财务统计，是唯一的财务数据来源

这个修复提高了数据的准确性和一致性，避免了用户混淆。
