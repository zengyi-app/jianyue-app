# 修复管理员仪表盘404错误

## 修复时间
2026-02-13

## 问题描述

用户反馈：进入管理员后台时，仪表盘页面加载失败，浏览器控制台显示：

```
Failed to load resource: the server responded with a status of 404 (Not Found)
加载仪表盘数据失败: Object
```

## 问题分析

### 根本原因

仪表盘页面调用了 `getTopCreators` 函数，该函数在前端代码中存在，但对应的数据库 RPC 函数 `get_top_creators` 不存在，导致404错误。

### 调用链路

```
AdminDashboardPage.tsx
  ↓
loadDashboardData()
  ↓
Promise.all([
  getDashboardStats(),           ✅ 存在
  getFinancialOverviewStats(),   ✅ 存在
  getUserGrowthTrend(7),         ✅ 存在
  getTaskTrend(7),               ✅ 存在
  getTopCreators('credit_score', 10), ❌ 数据库函数不存在
])
  ↓
404 错误
```

### 为什么会出现这个问题

在之前的信用分系统重构过程中，可能：
1. 该函数从未被创建
2. 或者在某次迁移中被意外删除
3. 前端代码引用了尚未实现的功能

## 解决方案

### 创建 get_top_creators 函数

```sql
CREATE OR REPLACE FUNCTION public.get_top_creators(
  p_metric text DEFAULT 'credit_score',
  p_limit integer DEFAULT 10
)
RETURNS TABLE(
  user_id uuid,
  nickname text,
  avatar_url text,
  credit_score numeric,
  completion_rate numeric,
  average_rating numeric,
  total_completed integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 根据不同的指标排序
  IF p_metric = 'completion_rate' THEN
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      ((cs.creator_score + COALESCE(cs.creator_adjustment, 0))::NUMERIC / 20.0) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY cs.creator_completion_rate DESC
    LIMIT p_limit;
  ELSIF p_metric = 'average_rating' THEN
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      ((cs.creator_score + COALESCE(cs.creator_adjustment, 0))::NUMERIC / 20.0) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY cs.creator_rating_rate DESC
    LIMIT p_limit;
  ELSE
    -- 默认按信用分排序
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      ((cs.creator_score + COALESCE(cs.creator_adjustment, 0))::NUMERIC / 20.0) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) DESC
    LIMIT p_limit;
  END IF;
END;
$$;
```

### 关键设计点

1. **支持多种排序指标**：
   - `credit_score`：按信用分排序（默认）
   - `completion_rate`：按完成率排序
   - `average_rating`：按平均评分排序

2. **使用新的信用分计算公式**：
   ```sql
   (cs.creator_score + COALESCE(cs.creator_adjustment, 0))::NUMERIC / 20.0
   ```
   - 系统分数 + 调整分数，然后转换为5分制
   - 与新的双轨制信用分系统保持一致

3. **过滤条件**：
   - 只返回有接单记录的创作者（`cs.total_tasks_taken > 0`）
   - 避免返回从未接过任务的用户

4. **安全性**：
   - 使用 `SECURITY DEFINER` 确保函数有足够权限访问数据
   - 不需要管理员ID参数，因为这是公开的排行榜数据

## 测试验证

### 测试场景1：按信用分排序

```sql
SELECT * FROM get_top_creators('credit_score', 5);
```

**预期结果**：
- 返回信用分最高的5个创作者
- 信用分 = (系统分数 + 调整分数) / 20.0
- 按信用分降序排列

**实际测试结果**：
```
user_id: 94ff622d-2645-458c-8d87-ae506f117af2
credit_score: 4.75
completion_rate: 87.50
average_rating: 100.00
total_completed: 7

user_id: 099676c8-661e-4875-8dd0-10d42dbcea00
credit_score: 4.50
completion_rate: 100.00
average_rating: 100.00
total_completed: 5

user_id: 69114ece-5d09-45a6-8d6b-35330f36c0df
credit_score: 4.35
completion_rate: 100.00
average_rating: 100.00
total_completed: 3
```
✅ **测试通过**

### 测试场景2：按完成率排序

```sql
SELECT * FROM get_top_creators('completion_rate', 5);
```

**预期结果**：
- 返回完成率最高的5个创作者
- 按完成率降序排列

### 测试场景3：按平均评分排序

```sql
SELECT * FROM get_top_creators('average_rating', 5);
```

**预期结果**：
- 返回平均评分最高的5个创作者
- 按平均评分降序排列

## 仪表盘数据加载流程

### 完整的数据加载

```typescript
const loadDashboardData = async () => {
  try {
    setLoading(true);
    const [statsData, financialData, userTrendData, taskTrendData, creatorsData] = await Promise.all([
      getDashboardStats(),                    // 基础统计数据
      getFinancialOverviewStats(),            // 财务概览
      getUserGrowthTrend(7),                  // 用户增长趋势（7天）
      getTaskTrend(7),                        // 任务趋势（7天）
      getTopCreators('credit_score', 10),     // 排行榜（前10名）
    ]);

    setStats(statsData);
    setFinancialStats(financialData);
    setUserTrend(userTrendData);
    setTaskTrend(taskTrendData);
    setTopCreators(creatorsData);
  } catch (error) {
    console.error('加载仪表盘数据失败:', error);
    toast.error('加载数据失败');
  } finally {
    setLoading(false);
  }
};
```

### 涉及的数据库函数

| 函数名 | 参数 | 返回值 | 状态 |
|--------|------|--------|------|
| `get_admin_dashboard_stats` | `p_admin_id` | JSONB | ✅ 正常 |
| `get_financial_overview_stats` | 无 | JSONB | ✅ 正常 |
| `get_user_growth_trend` | `p_days` | TABLE | ✅ 正常 |
| `get_task_trend` | `p_days` | TABLE | ✅ 正常 |
| `get_top_creators` | `p_metric`, `p_limit` | TABLE | ✅ 已修复 |

## 修改的文件

### 数据库
- `supabase/migrations/*_create_get_top_creators_function.sql` - 创建排行榜函数

### 前端
- 无需修改（前端代码已经正确调用了该函数）

## 相关文件

### 数据库函数
- `get_top_creators` - 获取排行榜数据

### 前端页面
- `src/pages/admin/AdminDashboardPage.tsx` - 管理员仪表盘页面

### API层
- `src/db/admin.ts` - `getTopCreators` 函数

## 预防措施

### 1. 函数存在性检查

在开发新功能时，确保：
1. 前端调用的所有 RPC 函数都已在数据库中创建
2. 函数签名（参数、返回值）与前端调用一致
3. 使用 `SECURITY DEFINER` 确保权限正确

### 2. 测试流程

在部署前：
1. 检查所有数据库函数是否存在
2. 测试每个函数是否能正常执行
3. 验证前端页面是否能正常加载

### 3. 错误处理

前端应该：
1. 使用 `try-catch` 捕获所有异步错误
2. 提供友好的错误提示
3. 记录详细的错误日志（包括函数名、参数）

## 总结

通过创建缺失的 `get_top_creators` 数据库函数，成功修复了管理员仪表盘的404错误。现在：

1. ✅ 仪表盘页面正常加载
2. ✅ 所有数据加载函数都存在且正常工作
3. ✅ 排行榜功能支持多种排序指标
4. ✅ 使用新的双轨制信用分计算公式
5. ✅ 函数有正确的权限设置（SECURITY DEFINER）

**关键要点**：
- 在信用分系统重构后，所有涉及信用分的查询都需要使用新的计算公式
- 前端调用的所有 RPC 函数必须在数据库中存在
- 使用 `Promise.all` 并行加载数据时，任何一个函数失败都会导致整个加载失败
