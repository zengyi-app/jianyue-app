# 双重评价系统问题分析报告

## 问题描述

用户反馈：作为任务发布方，可以评价两次，而且两次显示的评价界面不一样。

## 问题确认

✅ **确认存在两个独立的评价系统**

### 系统1：旧评价系统（reviews）

**数据库表：**
- `reviews` 表（在 `00001_create_initial_schema.sql` 中创建）

**组件：**
- `ReviewDialog.tsx` - 旧的评价对话框

**使用位置：**
- `TaskChatPage.tsx` - 在聊天页面中，确认验收作品后弹出评价

**API 函数：**
- `createReview()` - 插入到 `reviews` 表
- `hasUserReviewedTask()` - 检查 `reviews` 表

**评价流程：**
```
确认验收作品
    ↓
弹出 ReviewDialog
    ↓
提交评价
    ↓
写入 reviews 表
    ↓
更新用户统计（updateUserStats）
```

### 系统2：新信用系统（ratings + credit_scores）

**数据库表：**
- `ratings` 表（在 `00020_create_credit_system_tables.sql` 中创建）
- `credit_scores` 表

**组件：**
- `RatingDialog.tsx` - 新的评价对话框（在 `components/credit/` 目录下）

**使用位置：**
- `TaskDetailPage.tsx` - 在任务详情页中，点击"去评价"按钮

**API 函数：**
- Edge Function: `submit-rating` - 插入到 `ratings` 表并更新 `credit_scores`
- `hasUserRatedTask()` - 检查 `ratings` 表

**评价流程：**
```
任务完成
    ↓
点击"去评价"按钮
    ↓
弹出 RatingDialog
    ↓
提交评价
    ↓
调用 Edge Function
    ↓
写入 ratings 表
    ↓
更新 credit_scores 表
```

## 问题分析

### 1. 两个系统互不关联

```typescript
// TaskChatPage.tsx - 使用旧系统检查
const reviewed = await hasUserReviewedTask(id, user.id);  // 检查 reviews 表
setHasReviewed(reviewed);

// TaskDetailPage.tsx - 使用新系统检查
const reviewed = await hasUserRatedTask(id, user.id);     // 检查 ratings 表
setHasReviewed(reviewed);
```

**结果：**
- 在聊天页面评价后，`reviews` 表有记录
- 但 `ratings` 表没有记录
- 所以在任务详情页仍然显示"去评价"按钮
- 用户可以再次评价，写入 `ratings` 表

### 2. 数据不同步

- 旧系统的评价数据在 `reviews` 表
- 新系统的评价数据在 `ratings` 表
- 两个表的数据完全独立，没有同步机制

### 3. 信用分计算混乱

- 旧系统：通过 `updateUserStats()` 更新统计数据
- 新系统：通过 Edge Function 更新 `credit_scores` 表
- 可能导致信用分计算不准确

## 影响范围

### 用户体验问题

1. **重复评价**：用户可以对同一个任务评价两次
2. **界面不一致**：两次评价的界面不同，造成困惑
3. **数据混乱**：评价数据分散在两个表中

### 数据完整性问题

1. **评价记录重复**：同一个任务可能有两条评价记录
2. **信用分不准确**：可能被重复计算或遗漏
3. **统计数据错误**：完成率、好评率等指标可能不准确

### 代码维护问题

1. **代码冗余**：两套评价系统的代码
2. **逻辑复杂**：需要同时维护两套系统
3. **容易出错**：开发者可能不清楚应该使用哪个系统

## 解决方案

### 方案1：完全迁移到新系统（推荐）

**步骤：**

1. **数据迁移**
   - 将 `reviews` 表的数据迁移到 `ratings` 表
   - 更新 `credit_scores` 表

2. **代码清理**
   - 删除 `ReviewDialog.tsx`（旧组件）
   - 删除 `createReview()`、`hasUserReviewedTask()` 等旧 API
   - 更新 `TaskChatPage.tsx` 使用 `RatingDialog`

3. **统一检查逻辑**
   - 所有地方都使用 `hasUserRatedTask()` 检查

**优点：**
- 彻底解决问题
- 代码简洁统一
- 使用新的信用系统

**缺点：**
- 需要数据迁移
- 改动较大

### 方案2：保留旧系统，禁用新系统

**步骤：**

1. 删除 `RatingDialog` 相关代码
2. 所有地方都使用 `ReviewDialog`
3. 删除 `ratings` 和 `credit_scores` 表

**优点：**
- 改动较小
- 不需要数据迁移

**缺点：**
- 失去新信用系统的功能
- 不符合产品规划

### 方案3：临时修复（快速止血）

**步骤：**

1. 在 `TaskDetailPage.tsx` 中同时检查两个表
2. 如果任一表有评价记录，就显示"已评价"

```typescript
// 检查是否已评价（检查两个系统）
const [reviewedOld, reviewedNew] = await Promise.all([
  hasUserReviewedTask(id, user.id),  // 旧系统
  hasUserRatedTask(id, user.id),     // 新系统
]);
const reviewed = reviewedOld || reviewedNew;
setHasReviewed(reviewed);
```

**优点：**
- 快速修复，立即生效
- 改动最小

**缺点：**
- 治标不治本
- 仍然存在两套系统

## 推荐方案

**建议采用方案1：完全迁移到新系统**

理由：
1. 新信用系统功能更完善（5星评价、信用分计算）
2. 符合产品规划方向
3. 彻底解决问题，避免后续困扰
4. 代码更清晰，易于维护

## 实施计划

### 第一阶段：临时修复（立即执行）

1. 修改 `TaskDetailPage.tsx`，同时检查两个表
2. 防止用户重复评价

### 第二阶段：完全迁移（计划执行）

1. 创建数据迁移脚本
2. 迁移 `reviews` 数据到 `ratings`
3. 更新 `TaskChatPage.tsx` 使用新组件
4. 删除旧代码
5. 删除 `reviews` 表

### 第三阶段：验证测试

1. 测试评价流程
2. 验证信用分计算
3. 检查数据完整性

## 相关文件

### 需要修改的文件

**立即修复：**
- `src/pages/TaskDetailPage.tsx` - 同时检查两个表

**完全迁移：**
- `src/pages/TaskChatPage.tsx` - 替换为 RatingDialog
- `src/components/ReviewDialog.tsx` - 删除
- `src/db/api.ts` - 删除旧 API 函数
- `supabase/migrations/` - 创建数据迁移脚本

### 数据库表

**旧系统：**
- `reviews` 表

**新系统：**
- `ratings` 表
- `credit_scores` 表

## 总结

确认存在两个独立的评价系统，导致用户可以重复评价。建议采用完全迁移到新系统的方案，彻底解决问题。短期内可以先实施临时修复，防止用户重复评价。

---

**分析时间**：2026-01-29  
**问题状态**：✅ 已确认  
**影响等级**：🔴 高（影响用户体验和数据准确性）  
**建议优先级**：⚠️ 高优先级处理
