# 评价系统统一迁移方案

## 当前状态

✅ **临时修复已完成**
- 修改 `TaskDetailPage.tsx`，同时检查 `reviews` 和 `ratings` 两个表
- 防止用户重复评价
- 立即生效

## 完整迁移方案

### 目标

将旧评价系统（reviews）完全迁移到新信用系统（ratings + credit_scores），实现：
1. 统一评价入口和界面
2. 数据完整性和一致性
3. 准确的信用分计算
4. 代码简洁易维护

### 迁移步骤

#### 第一步：数据迁移

创建迁移脚本，将 `reviews` 表数据迁移到 `ratings` 表：

```sql
-- 迁移脚本：将 reviews 数据迁移到 ratings
-- 文件名：supabase/migrations/xxxxx_migrate_reviews_to_ratings.sql

-- 1. 将 reviews 数据插入到 ratings 表
INSERT INTO ratings (
  task_id,
  rater_id,
  ratee_id,
  rater_role,
  rating,
  comment,
  created_at
)
SELECT 
  r.task_id,
  r.reviewer_id as rater_id,
  r.reviewee_id as ratee_id,
  -- 判断评价者角色
  CASE 
    WHEN r.reviewer_id = t.publisher_id THEN 'publisher'
    ELSE 'creator'
  END as rater_role,
  r.rating,
  r.comment,
  r.created_at
FROM reviews r
JOIN tasks t ON r.task_id = t.id
WHERE NOT EXISTS (
  -- 避免重复迁移
  SELECT 1 FROM ratings rt 
  WHERE rt.task_id = r.task_id 
  AND rt.rater_id = r.reviewer_id
);

-- 2. 重新计算所有用户的信用分
-- 这将触发 Edge Function 重新计算
-- 或者直接调用 update_credit_scores 函数
SELECT update_credit_scores(id) 
FROM profiles;

-- 3. 备份 reviews 表（可选）
CREATE TABLE reviews_backup AS SELECT * FROM reviews;

-- 4. 删除 reviews 表（谨慎操作，确保数据已迁移）
-- DROP TABLE reviews;
```

#### 第二步：更新 TaskChatPage

将 `TaskChatPage.tsx` 中的 `ReviewDialog` 替换为 `RatingDialog`：

```typescript
// 修改前
import { ReviewDialog } from '@/components/ReviewDialog';

const handleSubmitReview = async (rating: number, comment: string, isOntime: boolean) => {
  await createReview({
    task_id: id,
    reviewer_id: user.id,
    reviewee_id: revieweeId,
    rating,
    comment: comment || undefined,
    is_ontime: isOntime,
  });
  // ...
};

<ReviewDialog
  open={reviewDialogOpen}
  onOpenChange={setReviewDialogOpen}
  onSubmit={handleSubmitReview}
  revieweeName={...}
  isPublisher={...}
/>

// 修改后
import RatingDialog from '@/components/credit/RatingDialog';

const handleRatingSuccess = () => {
  setHasReviewed(true);
  loadTaskDetail();
};

<RatingDialog
  open={reviewDialogOpen}
  onOpenChange={setReviewDialogOpen}
  taskId={id}
  rateeId={
    task.publisher_id === user.id
      ? task.selected_creator_id || ''
      : task.publisher_id
  }
  rateeName={
    task.publisher_id === user.id
      ? task.selected_creator?.nickname || '创作者'
      : task.publisher?.nickname || '发布者'
  }
  raterRole={task.publisher_id === user.id ? 'publisher' : 'creator'}
  onSuccess={handleRatingSuccess}
/>
```

#### 第三步：更新检查逻辑

将所有 `hasUserReviewedTask` 替换为 `hasUserRatedTask`：

```typescript
// TaskChatPage.tsx
// 修改前
const reviewed = await hasUserReviewedTask(id, user.id);

// 修改后
const reviewed = await hasUserRatedTask(id, user.id);
```

```typescript
// TaskDetailPage.tsx
// 修改前（临时修复）
const [reviewedOld, reviewedNew] = await Promise.all([
  hasUserReviewedTask(id, user.id),
  hasUserRatedTask(id, user.id),
]);
const reviewed = reviewedOld || reviewedNew;

// 修改后（完全迁移）
const reviewed = await hasUserRatedTask(id, user.id);
```

#### 第四步：删除旧代码

删除以下文件和函数：

**删除文件：**
- `src/components/ReviewDialog.tsx`

**删除 API 函数（src/db/api.ts）：**
```typescript
// 删除这些函数
export const createReview = async (review: Omit<Review, 'id' | 'created_at'>) => { ... };
export const getTaskReviews = async (taskId: string) => { ... };
export const hasUserReviewedTask = async (taskId: string, reviewerId: string) => { ... };
```

**删除类型定义（src/types/types.ts）：**
```typescript
// 删除 Review 接口
export interface Review {
  id: string;
  task_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment?: string;
  is_ontime: boolean;
  created_at: string;
}
```

#### 第五步：数据库清理

确认数据迁移成功后，删除旧表：

```sql
-- 确认 ratings 表数据完整
SELECT COUNT(*) FROM ratings;
SELECT COUNT(*) FROM reviews_backup;

-- 如果数据一致，删除 reviews 表
DROP TABLE IF EXISTS reviews;

-- 保留备份表一段时间，确保没有问题后再删除
-- DROP TABLE IF EXISTS reviews_backup;
```

### 测试验证

#### 测试场景1：聊天页面评价

**步骤：**
1. 进入任务聊天页面
2. 确认验收作品
3. 弹出评价对话框
4. 提交评价

**验证：**
- ✅ 弹出的是 RatingDialog（新界面）
- ✅ 评价数据写入 ratings 表
- ✅ credit_scores 表更新
- ✅ 不再写入 reviews 表

#### 测试场景2：任务详情页评价

**步骤：**
1. 进入已完成的任务详情页
2. 点击"去评价"按钮
3. 提交评价

**验证：**
- ✅ 弹出 RatingDialog
- ✅ 评价数据写入 ratings 表
- ✅ credit_scores 表更新

#### 测试场景3：防止重复评价

**步骤：**
1. 在聊天页面评价
2. 刷新任务详情页
3. 检查是否显示"去评价"按钮

**验证：**
- ✅ 显示"您已完成评价"
- ✅ 不显示"去评价"按钮
- ✅ 无法重复评价

#### 测试场景4：信用分计算

**步骤：**
1. 完成多个任务并评价
2. 查看用户信用分

**验证：**
- ✅ 信用分正确计算
- ✅ 完成率、好评率、按时率准确
- ✅ 历史评价数据正确迁移

### 回滚方案

如果迁移出现问题，可以回滚：

```sql
-- 1. 从备份恢复 reviews 表
CREATE TABLE reviews AS SELECT * FROM reviews_backup;

-- 2. 删除迁移的 ratings 数据（可选）
DELETE FROM ratings 
WHERE created_at >= '2026-01-29';  -- 迁移开始时间

-- 3. 恢复代码
-- 使用 git 回滚到迁移前的版本
```

### 风险评估

#### 高风险

1. **数据丢失**
   - 风险：迁移过程中数据丢失
   - 缓解：先备份，再迁移，验证后删除

2. **信用分计算错误**
   - 风险：迁移后信用分不准确
   - 缓解：迁移后重新计算所有用户信用分

#### 中风险

1. **用户体验中断**
   - 风险：迁移期间用户无法评价
   - 缓解：选择低峰期迁移，快速执行

2. **代码兼容性**
   - 风险：删除旧代码后其他地方报错
   - 缓解：全局搜索引用，确保清理干净

#### 低风险

1. **界面变化**
   - 风险：用户不适应新界面
   - 缓解：新界面更美观，功能更完善

### 时间估算

- **数据迁移**：30 分钟
- **代码修改**：1 小时
- **测试验证**：1 小时
- **数据库清理**：30 分钟

**总计：约 3 小时**

### 执行检查清单

#### 迁移前

- [ ] 备份 reviews 表数据
- [ ] 确认 ratings 表结构正确
- [ ] 确认 Edge Function 正常工作
- [ ] 通知用户系统维护（可选）

#### 迁移中

- [ ] 执行数据迁移脚本
- [ ] 验证数据迁移完整性
- [ ] 更新 TaskChatPage.tsx
- [ ] 更新 TaskDetailPage.tsx
- [ ] 删除旧代码
- [ ] 运行 lint 检查

#### 迁移后

- [ ] 测试聊天页面评价
- [ ] 测试任务详情页评价
- [ ] 验证防止重复评价
- [ ] 检查信用分计算
- [ ] 监控错误日志
- [ ] 确认无问题后删除 reviews 表

### 相关文件清单

#### 需要修改的文件

```
src/pages/TaskChatPage.tsx          - 替换为 RatingDialog
src/pages/TaskDetailPage.tsx        - 移除临时修复代码
src/components/ReviewDialog.tsx     - 删除
src/db/api.ts                       - 删除旧 API 函数
src/types/types.ts                  - 删除 Review 接口
```

#### 需要创建的文件

```
supabase/migrations/xxxxx_migrate_reviews_to_ratings.sql  - 数据迁移脚本
```

### 后续优化

迁移完成后，可以进一步优化：

1. **评价提醒**
   - 任务完成后自动提醒评价
   - 未评价的任务在个人中心显示

2. **评价展示**
   - 在用户主页展示收到的评价
   - 支持查看历史评价

3. **评价分析**
   - 统计评价趋势
   - 分析用户行为

4. **评价激励**
   - 评价后获得积分
   - 好评率高的用户获得推荐

## 总结

通过完整的迁移方案，可以彻底解决双重评价系统的问题，实现：

- ✅ 统一的评价入口和界面
- ✅ 准确的信用分计算
- ✅ 简洁的代码结构
- ✅ 良好的用户体验

建议在低峰期执行迁移，确保数据安全和系统稳定。

---

**方案制定时间**：2026-01-29  
**预计执行时间**：3 小时  
**风险等级**：中等  
**建议执行时间**：低峰期（凌晨或周末）
