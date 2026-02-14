# 自动评价功能说明文档

## 功能概述

为了保证平台信用体系的正常运行，系统实施了自动评价机制：**任务完成后24小时内如果双方未完成评价，系统将自动给予5星好评**。

## 功能目标

1. **保证信用体系完整性**：避免因未评价导致信用分计算不准确
2. **提升用户体验**：减少因等待评价而产生的焦虑
3. **鼓励及时评价**：通过自动评价机制，鼓励用户及时完成真实评价
4. **公平公正**：默认好评体现了对双方合作的认可

## 技术实现

### 1. 数据库变更

#### 新增字段

**tasks表**：
- `completed_at` (TIMESTAMP WITH TIME ZONE): 任务完成时间，用于计算自动评价时间

**ratings表**：
- `is_auto_rating` (BOOLEAN): 标记是否为系统自动评分

#### 触发器

创建了`set_task_completed_at()`触发器函数，当任务状态变为`completed`时，自动设置`completed_at`字段为当前时间。

```sql
CREATE OR REPLACE FUNCTION set_task_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

### 2. Edge Function

创建了`auto-rate-completed-tasks` Edge Function，用于处理自动评价逻辑。

#### 功能流程

1. **查询待评价任务**
   - 查询所有`status = 'completed'`的任务
   - 筛选`completed_at`超过24小时的任务

2. **检查评价状态**
   - 检查每个任务是否有发布者评价（`rater_role = 'publisher'`）
   - 检查每个任务是否有创作者评价（`rater_role = 'creator'`）

3. **添加自动评价**
   - 如果缺少发布者评价，添加发布者对创作者的5星评价
   - 如果缺少创作者评价，添加创作者对发布者的5星评价
   - 标记`is_auto_rating = true`
   - 评价内容：`系统自动评价：任务完成24小时未评价，默认好评`

4. **更新信用分**
   - 批量插入自动评价后，调用`calculate-credit-score`函数
   - 重新计算所有受影响用户的信用分

#### 调用方式

```bash
curl -X POST "https://backend.appmiaoda.com/projects/supabase262858642380861440/functions/v1/auto-rate-completed-tasks" \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json"
```

#### 返回示例

```json
{
  "success": true,
  "message": "自动评价处理完成",
  "processed": 3,
  "ratingsAdded": 6,
  "usersAffected": 4,
  "tasks": [
    {
      "id": "44444444-4444-4444-4444-444444444441",
      "title": "电商产品视频",
      "completed_at": "2025-01-06T09:00:00+08:00"
    }
  ]
}
```

### 3. 前端展示

#### AutoRatingNotice组件

创建了`AutoRatingNotice`组件，用于在多个位置展示自动评价规则。

**两种展示模式**：

1. **完整模式** (`variant="default"`)
   - 使用Alert组件
   - 显示完整的规则说明
   - 适用于信用分说明等重要位置

2. **紧凑模式** (`variant="compact"`)
   - 简洁的文字提示
   - 适用于评价对话框、任务详情等位置

#### 展示位置

1. **信用分说明对话框** (`CreditScoreExplanationDialog`)
   - 在信用等级说明后添加自动评价规则
   - 帮助用户理解信用分计算机制

2. **评价对话框** (`RatingDialog`)
   - 在评价提示后添加紧凑提示
   - 提醒用户及时评价的重要性

3. **任务详情页** (`TaskDetailPage`)
   - 在"去评价"按钮下方添加紧凑提示
   - 告知用户自动评价规则

## 使用场景

### 场景1：任务正常完成，双方及时评价

```
时间线：
T0: 任务完成 (completed_at = T0)
T1: 发布者评价创作者 (T1 < T0 + 24h)
T2: 创作者评价发布者 (T2 < T0 + 24h)

结果：
- 双方评价正常记录
- 信用分正常更新
- 不触发自动评价
```

### 场景2：任务完成，仅一方评价

```
时间线：
T0: 任务完成 (completed_at = T0)
T1: 发布者评价创作者 (T1 < T0 + 24h)
T2: 24小时后，创作者未评价

结果：
- 发布者评价正常记录
- 系统自动添加创作者对发布者的5星评价
- 标记 is_auto_rating = true
- 重新计算双方信用分
```

### 场景3：任务完成，双方都未评价

```
时间线：
T0: 任务完成 (completed_at = T0)
T1: 24小时后，双方都未评价

结果：
- 系统自动添加发布者对创作者的5星评价
- 系统自动添加创作者对发布者的5星评价
- 标记 is_auto_rating = true
- 重新计算双方信用分
```

## 实际案例

### 案例：用户13678150595信用分修复

**问题描述**：
- 用户作为创作者完成了3个任务
- 3个任务都没有评分记录
- 导致好评率显示0%，信用分偏低（59分）

**解决方案**：
1. 手动为3个任务添加自动评分（模拟24小时后的自动评价）
2. 重新计算用户信用分

**结果**：
- **creator_rating_rate**: 0% → 100%
- **creator_ontime_rate**: 0% → 100%
- **creator_score**: 59分 → 86分
- **overall_score**: 63分 → 75分

**SQL操作**：
```sql
-- 添加自动评分
INSERT INTO ratings (task_id, rater_id, ratee_id, rater_role, rating, comment, is_ontime_delivery, is_auto_rating)
VALUES 
  ('44444444-4444-4444-4444-444444444441', '94ff622d-2645-458c-8d87-ae506f117af2', '099676c8-661e-4875-8dd0-10d42dbcea00', 'publisher', 5, '系统自动评价：任务完成24小时未评价，默认好评', true, true),
  ('33333333-3333-3333-3333-333333333331', '69114ece-5d09-45a6-8d6b-35330f36c0df', '099676c8-661e-4875-8dd0-10d42dbcea00', 'publisher', 5, '系统自动评价：任务完成24小时未评价，默认好评', true, true),
  ('22222222-2222-2222-2222-222222222221', 'da0fe2b7-0a5f-4406-8ec4-fb78cbc2ebf2', '099676c8-661e-4875-8dd0-10d42dbcea00', 'publisher', 5, '系统自动评价：任务完成24小时未评价，默认好评', true, true);

INSERT INTO ratings (task_id, rater_id, ratee_id, rater_role, rating, comment, is_auto_rating)
VALUES 
  ('44444444-4444-4444-4444-444444444441', '099676c8-661e-4875-8dd0-10d42dbcea00', '94ff622d-2645-458c-8d87-ae506f117af2', 'creator', 5, '系统自动评价：任务完成24小时未评价，默认好评', true),
  ('33333333-3333-3333-3333-333333333331', '099676c8-661e-4875-8dd0-10d42dbcea00', '69114ece-5d09-45a6-8d6b-35330f36c0df', 'creator', 5, '系统自动评价：任务完成24小时未评价，默认好评', true),
  ('22222222-2222-2222-2222-222222222221', '099676c8-661e-4875-8dd0-10d42dbcea00', 'da0fe2b7-0a5f-4406-8ec4-fb78cbc2ebf2', 'creator', 5, '系统自动评价：任务完成24小时未评价，默认好评', true);
```

## 定时任务配置

### 方案1：使用Supabase Cron（推荐）

在Supabase Dashboard中配置定时任务，每小时执行一次自动评价检查。

```sql
-- 创建定时任务（需要在Supabase Dashboard中配置）
-- 每小时执行一次
SELECT cron.schedule(
  'auto-rate-completed-tasks',
  '0 * * * *',  -- 每小时的第0分钟执行
  $$
  SELECT net.http_post(
    url := 'https://backend.appmiaoda.com/projects/supabase262858642380861440/functions/v1/auto-rate-completed-tasks',
    headers := '{"Authorization": "Bearer YOUR_SERVICE_ROLE_KEY", "Content-Type": "application/json"}'::jsonb
  );
  $$
);
```

### 方案2：使用外部定时任务服务

使用GitHub Actions、Vercel Cron、或其他定时任务服务，定期调用Edge Function。

**GitHub Actions示例**：
```yaml
name: Auto Rate Completed Tasks

on:
  schedule:
    - cron: '0 * * * *'  # 每小时执行一次

jobs:
  auto-rate:
    runs-on: ubuntu-latest
    steps:
      - name: Call Edge Function
        run: |
          curl -X POST "https://backend.appmiaoda.com/projects/supabase262858642380861440/functions/v1/auto-rate-completed-tasks" \
            -H "Authorization: Bearer ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}" \
            -H "Content-Type: application/json"
```

## 监控与维护

### 监控指标

1. **自动评价执行频率**
   - 每小时执行一次
   - 记录每次执行的处理任务数

2. **自动评价比例**
   - 统计自动评价占总评价的比例
   - 如果比例过高（>30%），需要优化评价提醒机制

3. **用户评价及时性**
   - 统计用户在24小时内完成评价的比例
   - 目标：>70%的任务在24小时内完成评价

### 数据查询

```sql
-- 查询自动评价统计
SELECT 
  COUNT(*) FILTER (WHERE is_auto_rating = true) as auto_ratings,
  COUNT(*) FILTER (WHERE is_auto_rating = false) as manual_ratings,
  ROUND(COUNT(*) FILTER (WHERE is_auto_rating = true)::numeric / COUNT(*) * 100, 2) as auto_rating_percentage
FROM ratings;

-- 查询最近7天的自动评价趋势
SELECT 
  DATE(created_at) as date,
  COUNT(*) FILTER (WHERE is_auto_rating = true) as auto_ratings,
  COUNT(*) FILTER (WHERE is_auto_rating = false) as manual_ratings
FROM ratings
WHERE created_at >= NOW() - INTERVAL '7 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;

-- 查询未评价的已完成任务（超过24小时）
SELECT 
  t.id,
  t.title,
  t.completed_at,
  NOW() - t.completed_at as time_since_completion,
  (SELECT COUNT(*) FROM ratings r WHERE r.task_id = t.id AND r.rater_role = 'publisher') as publisher_rating_count,
  (SELECT COUNT(*) FROM ratings r WHERE r.task_id = t.id AND r.rater_role = 'creator') as creator_rating_count
FROM tasks t
WHERE t.status = 'completed'
  AND t.completed_at IS NOT NULL
  AND t.completed_at < NOW() - INTERVAL '24 hours'
  AND (
    (SELECT COUNT(*) FROM ratings r WHERE r.task_id = t.id AND r.rater_role = 'publisher') = 0
    OR
    (SELECT COUNT(*) FROM ratings r WHERE r.task_id = t.id AND r.rater_role = 'creator') = 0
  )
ORDER BY t.completed_at DESC;
```

## 优化建议

### 短期优化（1-2周）

1. **增强评价提醒**
   - 任务完成后立即发送评价提醒通知
   - 12小时后再次提醒
   - 20小时后最后提醒（距离自动评价还有4小时）

2. **评价激励机制**
   - 完成评价可以获得积分或优惠券
   - 连续及时评价可以获得额外奖励

3. **评价便捷性**
   - 在通知中直接提供评价链接
   - 简化评价流程，减少步骤

### 中期优化（1个月）

1. **智能评价时间**
   - 根据用户活跃时间，选择最佳提醒时间
   - 避免在用户休息时间发送提醒

2. **评价质量提升**
   - 提供评价模板，帮助用户快速完成评价
   - 鼓励用户撰写详细评价

3. **数据分析**
   - 分析哪些类型的任务更容易被及时评价
   - 优化不同任务类型的评价提醒策略

### 长期优化（3个月）

1. **个性化评价策略**
   - 根据用户历史评价行为，调整提醒频率
   - 对于经常及时评价的用户，减少提醒频率

2. **评价社区建设**
   - 展示优质评价案例
   - 鼓励用户互相学习

3. **评价体系完善**
   - 引入更多评价维度
   - 提供更详细的评价反馈

## 常见问题

### Q1: 为什么选择5星作为默认评价？

**A**: 5星评价体现了对双方合作的认可。如果任务能够顺利完成，说明双方的合作是成功的。默认5星评价既保证了信用体系的完整性，也体现了平台对用户的信任。

### Q2: 自动评价会不会导致信用分虚高？

**A**: 不会。自动评价只是在用户未评价的情况下提供一个默认值，避免信用分因缺少数据而无法计算。如果用户表现不佳，对方会在24小时内完成评价，给予真实的评分。

### Q3: 用户可以修改自动评价吗？

**A**: 不可以。评价一旦提交（包括自动评价）就不可修改。这是为了保证评价的真实性和公正性。

### Q4: 自动评价会影响按时率吗？

**A**: 会。自动评价中，发布者对创作者的评价会标记`is_ontime_delivery = true`，这会计入创作者的按时率统计。这是基于"任务能够完成，说明交付是及时的"这一假设。

### Q5: 如何避免恶意利用自动评价机制？

**A**: 
1. 24小时的等待期足够长，给予双方充分的评价时间
2. 如果用户表现不佳，对方会在24小时内完成真实评价
3. 系统会监控自动评价比例，如果某用户的自动评价比例过高，会触发人工审核
4. 平台会定期分析自动评价数据，优化评价机制

## 总结

自动评价功能是保证平台信用体系正常运行的重要机制。通过合理的设计和实施，既保证了信用分计算的准确性，又提升了用户体验。同时，通过多个位置的规则展示，让用户充分了解自动评价机制，建立信任和透明的平台环境。

---

**文档版本**: v1.0  
**最后更新**: 2026-01-30  
**维护人员**: 系统管理员
