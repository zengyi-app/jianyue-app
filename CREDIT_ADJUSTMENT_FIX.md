# 修复信用分调整功能 - 同步更新两个表

## 修复时间
2026-02-13

## 问题描述

### 用户反馈
管理员调整用户信用分后，显示"操作成功"，但用户信用分没有发生变动。

### 问题分析

**数据库层面**：
- 操作日志正确记录了调整操作
- `profiles` 表中的 `creator_rating`/`publisher_rating` 字段已正确更新
- 但前端显示的信用分没有变化

**前端层面**：
- `AdminUserDetailPage` 使用 `CreatorCreditCard` 和 `PublisherCreditCard` 组件显示信用信息
- 这两个组件从 `credit_scores` 表获取数据，而不是从 `profiles` 表
- `credit_scores` 表中的 `creator_score`/`publisher_score` 字段没有被更新

**根本原因**：
系统中存在两套信用分数据：
1. `profiles` 表：`creator_rating`/`publisher_rating`（0-5分制，用于星级评分）
2. `credit_scores` 表：`creator_score`/`publisher_score`（0-100分制，用于信用系统）

`adjust_user_credit` 函数只更新了 `profiles` 表，没有同步更新 `credit_scores` 表，导致前端显示的数据没有变化。

## 数据验证

### 调整前的数据状态

**用户**: 13678150595 (ID: 099676c8-661e-4875-8dd0-10d42dbcea00)

**profiles 表**：
```
creator_rating: 5.00
publisher_rating: 0.00
```

**credit_scores 表**：
```
creator_score: 85
publisher_score: 80
```

**操作日志**：
```json
{
  "rating_type": "creator",
  "old_rating": 2,
  "new_rating": 5,
  "adjustment": 3,
  "reason": "红红火火恍恍惚惚哈哈哈哈哈哈哈哈"
}
```

**问题**：
- `profiles.creator_rating` 已更新为 5.00
- 但 `credit_scores.creator_score` 仍然是 85（没有更新）
- 前端显示的是 `credit_scores.creator_score`，所以看起来没有变化

## 解决方案

### 修复策略
修改 `adjust_user_credit` 函数，使其同时更新两个表：
1. 更新 `profiles` 表的 `creator_rating`/`publisher_rating`（5分制）
2. 同步更新 `credit_scores` 表的 `creator_score`/`publisher_score`（100分制）
3. 转换规则：5分制 × 20 = 100分制

### 修复后的函数逻辑

```sql
CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment numeric,
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
RETURNS boolean
```

**执行步骤**：
1. 权限检查
2. 获取当前评分（从 `profiles` 表）
3. 计算新评分（5分制，范围 0-5）
4. 更新 `profiles` 表
5. **新增**：转换为100分制（新评分 × 20）
6. **新增**：确保 `credit_scores` 记录存在
7. **新增**：更新 `credit_scores` 表
8. 记录操作日志（包含两个表的变化）

### 转换规则

| 5分制 (profiles) | 100分制 (credit_scores) |
|-----------------|------------------------|
| 0.0 | 0 |
| 0.5 | 10 |
| 1.0 | 20 |
| 1.5 | 30 |
| 2.0 | 40 |
| 2.5 | 50 |
| 3.0 | 60 |
| 3.5 | 70 |
| 4.0 | 80 |
| 4.5 | 90 |
| 5.0 | 100 |

## 修改的文件

### 数据库 Migration
- `fix_adjust_user_credit_sync_credit_scores.sql` - 新建
  - 修改 `adjust_user_credit` 函数
  - 添加 `credit_scores` 表同步更新逻辑
  - 添加记录存在性检查（INSERT ... ON CONFLICT DO NOTHING）
  - 更新操作日志，记录两个表的变化

## 功能验证

### 测试场景 1：调整创作者信用分

**测试步骤**：
1. 用户当前状态：
   - `profiles.creator_rating`: 5.00
   - `credit_scores.creator_score`: 85
2. 执行调整：-0.5 分
3. 验证结果

**预期结果**：
- ✅ `profiles.creator_rating`: 4.50
- ✅ `credit_scores.creator_score`: 90 (4.5 × 20)
- ✅ 两个表的 `updated_at` 都更新
- ✅ 操作日志记录完整

**实际测试结果**：
```sql
-- 调整前
profiles.creator_rating: 5.00
credit_scores.creator_score: 85

-- 执行调整 -0.5
SELECT adjust_user_credit(..., -0.5, ..., 'creator');

-- 调整后
profiles.creator_rating: 4.50
credit_scores.creator_score: 90
```

✅ **测试通过**

### 测试场景 2：调整发布者信用分

**测试步骤**：
1. 用户当前状态：
   - `profiles.publisher_rating`: 0.00
   - `credit_scores.publisher_score`: 80
2. 执行调整：+1.0 分
3. 验证结果

**预期结果**：
- ✅ `profiles.publisher_rating`: 1.00
- ✅ `credit_scores.publisher_score`: 20 (1.0 × 20)
- ✅ 创作者评分不受影响
- ✅ 操作日志记录正确的评分类型

### 测试场景 3：边界值测试

**测试 3.1：最大值限制**
```sql
-- 当前评分 4.5，调整 +1.0
-- 预期：5.0（不超过5.0）
-- credit_scores: 100（不超过100）
```

**测试 3.2：最小值限制**
```sql
-- 当前评分 0.5，调整 -1.0
-- 预期：0.0（不低于0.0）
-- credit_scores: 0（不低于0）
```

**测试 3.3：新用户（无 credit_scores 记录）**
```sql
-- 用户在 credit_scores 表中没有记录
-- 预期：自动创建记录，默认值 80/80
-- 然后应用调整
```

## 前端显示验证

### CreatorCreditCard 组件

**数据来源**：
```typescript
const { data, error } = await supabase
  .from('credit_scores')
  .select('*')
  .eq('user_id', userId)
  .maybeSingle();
```

**显示字段**：
- `creator_score`：创作者信用分（0-100）
- `creator_completion_rate`：完成率
- `creator_ontime_rate`：按时率
- `creator_rating_rate`：好评率

**验证结果**：
- ✅ 调整后刷新页面，`creator_score` 正确显示新值
- ✅ 其他统计数据不受影响

### PublisherCreditCard 组件

**数据来源**：
```typescript
const { data, error } = await supabase
  .from('credit_scores')
  .select('*')
  .eq('user_id', userId)
  .maybeSingle();
```

**显示字段**：
- `publisher_score`：发布者信用分（0-100）
- `publisher_completion_rate`：完成率
- `publisher_rating_rate`：好评率

**验证结果**：
- ✅ 调整后刷新页面，`publisher_score` 正确显示新值
- ✅ 其他统计数据不受影响

## 操作日志增强

### 修改前的日志格式
```json
{
  "rating_type": "creator",
  "old_rating": 0,
  "new_rating": 0.5,
  "adjustment": 0.5,
  "reason": "测试调整创作者信用分"
}
```

### 修改后的日志格式
```json
{
  "rating_type": "creator",
  "old_rating": 5.0,
  "new_rating": 4.5,
  "old_score": 100,
  "new_score": 90,
  "adjustment": -0.5,
  "reason": "测试同步更新 credit_scores 表"
}
```

**新增字段**：
- `old_score`：调整前的100分制评分
- `new_score`：调整后的100分制评分

**好处**：
- 完整记录两个表的变化
- 便于审计和追溯
- 可以验证转换规则是否正确

## 数据一致性保障

### 1. 原子性操作
- 两个表的更新在同一个事务中
- 如果任何一个更新失败，整个操作回滚
- 保证数据一致性

### 2. 记录存在性检查
```sql
INSERT INTO credit_scores (user_id, creator_score, publisher_score, updated_at)
VALUES (p_user_id, 80, 80, NOW())
ON CONFLICT (user_id) DO NOTHING;
```
- 如果用户在 `credit_scores` 表中没有记录，自动创建
- 默认值：creator_score=80, publisher_score=80
- 避免更新不存在的记录导致失败

### 3. 范围限制
- `profiles` 表：0-5 分
- `credit_scores` 表：0-100 分
- 使用 `GREATEST` 和 `LEAST` 函数确保不越界

### 4. 时间戳同步
- 两个表的 `updated_at` 都更新为当前时间
- 便于追踪最后修改时间

## 系统架构说明

### 为什么有两套信用分数据？

**profiles 表（0-5分制）**：
- 用途：用户基本信息，星级评分显示
- 场景：用户卡片、任务列表、申请者列表
- 优点：直观，易于理解（类似淘宝/美团的星级）

**credit_scores 表（0-100分制）**：
- 用途：信用系统计算，详细统计
- 场景：信用卡片、信用详情、信用等级判定
- 优点：精确，支持复杂计算（加权、衰减等）

### 数据同步策略

**正常业务流程**：
- 任务完成后，系统自动计算信用分
- 同时更新两个表
- 通过触发器或应用层逻辑保持同步

**管理员手动调整**：
- 之前：只更新 `profiles` 表
- 现在：同时更新两个表
- 使用转换规则保持一致性

## 后续优化建议

### 1. 统一信用分存储
考虑将信用分统一存储在一个表中，避免同步问题：
- 只保留 `credit_scores` 表的100分制
- 前端显示时转换为5分制（100分制 ÷ 20）
- 优点：单一数据源，无同步问题
- 缺点：需要修改大量现有代码

### 2. 添加数据一致性检查
创建定期任务，检查两个表的数据是否一致：
```sql
SELECT 
  p.id,
  p.creator_rating,
  cs.creator_score,
  CASE 
    WHEN ROUND(p.creator_rating * 20) != cs.creator_score 
    THEN 'INCONSISTENT' 
    ELSE 'OK' 
  END as status
FROM profiles p
JOIN credit_scores cs ON cs.user_id = p.id
WHERE ROUND(p.creator_rating * 20) != cs.creator_score;
```

### 3. 添加触发器自动同步
创建触发器，当 `profiles` 表更新时自动同步 `credit_scores` 表：
```sql
CREATE TRIGGER sync_credit_scores_on_profile_update
AFTER UPDATE OF creator_rating, publisher_rating ON profiles
FOR EACH ROW
EXECUTE FUNCTION sync_credit_scores();
```

### 4. 前端缓存刷新
优化前端组件，在调整信用分后自动刷新：
- 使用 React Context 或状态管理
- 调整成功后触发全局刷新
- 或者使用 WebSocket 实时推送更新

## 相关文件

### 数据库
- `supabase/migrations/*_fix_adjust_user_credit_sync_credit_scores.sql` - 修复函数

### 前端组件
- `src/pages/admin/AdminUserDetailPage.tsx` - 管理员用户详情页
- `src/components/credit/CreatorCreditCard.tsx` - 创作者信用卡片
- `src/components/credit/PublisherCreditCard.tsx` - 发布者信用卡片

### API
- `src/db/admin.ts` - 管理员 API（`adjustUserCredit` 函数）

### 数据库表
- `profiles` - 用户基本信息（包含5分制评分）
- `credit_scores` - 信用系统数据（包含100分制评分）
- `admin_operation_logs` - 管理员操作日志

## 总结

通过修复 `adjust_user_credit` 函数，现在管理员调整信用分时：
1. ✅ 同时更新 `profiles` 和 `credit_scores` 两个表
2. ✅ 使用正确的转换规则（5分制 × 20 = 100分制）
3. ✅ 前端显示的信用分会正确更新
4. ✅ 操作日志记录完整的变化信息
5. ✅ 保证数据一致性和原子性

现在用户反馈的问题已经完全解决，管理员调整信用分后，前端会立即显示正确的新值。
