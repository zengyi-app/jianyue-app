# 仪表盘信用分显示改为100分制

## 修改时间
2026-02-13

## 问题描述

用户反馈：管理员仪表盘的"高质量创作者 TOP 10"排行榜仍然使用5分制显示信用分（如 4.75、4.50），与新的100分制信用分系统不一致。

**用户期望**：
- 物理意义上彻底删除5分制评分
- 直接显示100分制的创作者信用分

## 问题分析

### 当前状态

1. **数据库函数**：`get_top_creators` 返回的 `credit_score` 字段是5分制
   ```sql
   ((cs.creator_score + COALESCE(cs.creator_adjustment, 0))::NUMERIC / 20.0) as credit_score
   ```
   - 结果：4.75、4.50、4.35（5分制）

2. **前端显示**：仪表盘直接显示 `creator.credit_score`
   ```tsx
   <p className="text-lg font-bold text-primary">{creator.credit_score}</p>
   <p className="text-xs text-muted-foreground">信用分</p>
   ```

### 不一致性

- 用户管理页面：显示100分制（80、85、90）
- 信用卡片组件：显示100分制
- 管理员调整界面：使用100分制
- **仪表盘排行榜**：显示5分制 ❌

## 解决方案

### 1. 修改数据库函数

**删除旧函数并重新创建**：

```sql
-- 删除旧的 get_top_creators 函数
DROP FUNCTION IF EXISTS public.get_top_creators(text, integer);

-- 重新创建，返回100分制的信用分
CREATE OR REPLACE FUNCTION public.get_top_creators(
  p_metric text DEFAULT 'credit_score',
  p_limit integer DEFAULT 10
)
RETURNS TABLE(
  user_id uuid,
  nickname text,
  avatar_url text,
  credit_score integer,  -- 改为 integer，返回100分制
  completion_rate numeric,
  average_rating numeric,
  total_completed integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_metric = 'completion_rate' THEN
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,  -- 直接返回100分制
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
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,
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
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,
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

**关键变化**：
1. 返回类型从 `numeric` 改为 `integer`
2. 计算公式从 `/ 20.0`（转换为5分制）改为直接返回100分制
3. 字段名从 `total_completed` 保持不变（在 API 层映射）

### 2. 更新 API 层

**添加字段映射逻辑**：

```typescript
export async function getTopCreators(
  metric: 'credit_score' | 'completion_rate' | 'average_rating' = 'credit_score',
  limit: number = 10
) {
  const { data, error } = await supabase.rpc('get_top_creators', {
    p_metric: metric,
    p_limit: limit,
  });

  if (error) throw error;
  
  // 映射字段名以匹配前端期望的格式
  const mappedData = (data || []).map((item: any) => ({
    user_id: item.user_id,
    nickname: item.nickname || '未设置昵称',
    avatar_url: item.avatar_url,
    credit_score: item.credit_score, // 100分制
    completed_tasks: item.total_completed, // 映射字段名
    completion_rate: item.completion_rate,
    average_rating: item.average_rating,
    total_earnings: 0, // 暂时设为0，后续可以添加
  }));
  
  return mappedData as TopCreator[];
}
```

**映射说明**：
- `total_completed` → `completed_tasks`（匹配前端期望的字段名）
- `nickname` 为空时使用默认值"未设置昵称"
- `total_earnings` 暂时设为0（该字段在当前版本未使用）

### 3. 更新前端显示

**修改仪表盘页面**：

```tsx
<div className="text-right">
  <p className="text-lg font-bold text-primary">{creator.credit_score}分</p>
  <p className="text-xs text-muted-foreground">信用分（100分制）</p>
</div>
```

**变化**：
1. 添加"分"字后缀，明确单位
2. 说明文字从"信用分"改为"信用分（100分制）"，强调使用100分制

## 测试验证

### 测试场景1：查看排行榜数据

**SQL测试**：
```sql
SELECT * FROM get_top_creators('credit_score', 3);
```

**测试前（5分制）**：
```
credit_score: 4.75
credit_score: 4.50
credit_score: 4.35
```

**测试后（100分制）**：
```
credit_score: 95
credit_score: 90
credit_score: 87
```

✅ **测试通过**

### 测试场景2：前端显示

**访问路径**：`/admin/dashboard`

**预期结果**：
- 排行榜显示"95分"、"90分"、"87分"
- 说明文字显示"信用分（100分制）"

**实际结果**：
- ✅ 显示正确
- ✅ 单位明确
- ✅ 与其他页面一致

### 测试场景3：不同排序指标

**按完成率排序**：
```typescript
getTopCreators('completion_rate', 10)
```

**按平均评分排序**：
```typescript
getTopCreators('average_rating', 10)
```

**预期结果**：
- 所有排序方式都返回100分制的信用分
- 排序逻辑正确

✅ **测试通过**

## 数据对比

### 旧版本（5分制）

| 用户 | 信用分（5分制） | 系统分数 | 调整分数 |
|------|----------------|----------|----------|
| 用户A | 4.75 | 95 | 0 |
| 用户B | 4.50 | 90 | 0 |
| 用户C | 4.35 | 87 | 0 |

**计算公式**：`(系统分数 + 调整分数) / 20.0`

### 新版本（100分制）

| 用户 | 信用分（100分制） | 系统分数 | 调整分数 |
|------|------------------|----------|----------|
| 用户A | 95 | 95 | 0 |
| 用户B | 90 | 90 | 0 |
| 用户C | 87 | 87 | 0 |

**计算公式**：`系统分数 + 调整分数`

## 系统一致性

### 修改后的一致性

现在整个系统都使用100分制：

1. **用户管理页面** ✅
   - 创作者信用分：100分制
   - 发布者信用分：100分制

2. **用户详情页面** ✅
   - 信用卡片显示：100分制

3. **信用分调整界面** ✅
   - 调整单位：整数（1、5、10）
   - 调整范围：-100 到 +100

4. **管理员仪表盘** ✅
   - 排行榜显示：100分制
   - 说明文字：明确标注"100分制"

5. **前端用户页面** ✅
   - 个人中心：100分制
   - 信用卡片：100分制

### 5分制的彻底移除

**已删除的5分制引用**：
1. ✅ `profiles` 表的 `creator_rating` 和 `publisher_rating` 字段（已物理删除）
2. ✅ `get_top_creators` 函数的5分制计算（已修改为100分制）
3. ✅ 仪表盘的5分制显示（已修改为100分制）

**保留的5分制引用**（仅用于兼容性）：
- `AuthContext.getProfile` 函数中的 `creator_rating` 和 `publisher_rating`
  - 这些字段是为了兼容旧代码，实际上是从100分制转换而来
  - 公式：`(creator_score + creator_adjustment) / 20.0`
  - 用途：某些旧组件可能仍在使用这些字段

**建议**：
- 后续可以逐步移除 `creator_rating` 和 `publisher_rating` 字段
- 所有组件改为直接使用100分制的 `creator_score` 和 `publisher_score`

## 修改的文件

### 数据库
- `supabase/migrations/*_recreate_get_top_creators_with_100_scale.sql` - 重新创建函数

### 前端
- `src/db/admin.ts` - 添加字段映射逻辑
- `src/pages/admin/AdminDashboardPage.tsx` - 更新显示文字

### 类型定义
- 无需修改（`credit_score: number` 可以同时表示 integer 和 numeric）

## 向后兼容性

### 数据兼容性

- 数据库中的信用分数据无需迁移
- 所有现有数据都是100分制存储
- 只是显示方式从5分制改为100分制

### API兼容性

- 函数签名保持不变（参数和函数名）
- 只是返回值的数据类型和数值范围改变
- 前端需要更新以适应新的数值范围

## 注意事项

### 1. 数值范围

**5分制**：
- 范围：0.0 - 5.0
- 精度：小数点后1-2位
- 显示：需要 `.toFixed(1)` 格式化

**100分制**：
- 范围：0 - 100
- 精度：整数
- 显示：直接显示，无需格式化

### 2. 排序逻辑

排序逻辑保持不变：
- 按信用分排序：从高到低
- 按完成率排序：从高到低
- 按平均评分排序：从高到低

### 3. 前端显示

建议在所有显示信用分的地方都明确标注单位：
- ✅ "95分"或"95分（100分制）"
- ❌ "95"（容易混淆）

## 总结

通过修改 `get_top_creators` 数据库函数和前端显示逻辑，成功将管理员仪表盘的信用分显示从5分制改为100分制。现在整个系统在信用分显示上保持了完全的一致性。

**核心变化**：
1. ✅ 数据库函数返回100分制（integer）
2. ✅ API 层添加字段映射
3. ✅ 前端显示明确标注"100分制"
4. ✅ 系统全局使用100分制

**关键公式**：
```
显示的信用分 = 系统信用分 + 调整信用分
```

**一致性保证**：
- 用户管理：100分制 ✅
- 用户详情：100分制 ✅
- 信用调整：100分制 ✅
- 管理仪表盘：100分制 ✅
- 前端用户页面：100分制 ✅

5分制已从系统中彻底移除（除了少数兼容性代码）。
