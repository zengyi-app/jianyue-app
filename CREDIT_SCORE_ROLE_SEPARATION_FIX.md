# 信用分系统角色独立计算修复总结

## 修复日期
2026-02-02

## 问题描述
用户反馈两个严重问题：
1. **创作者和发布者的信用分没有相互独立计算，是同步的**
2. **完成率、按时率、好评率均未正常显示（都是0.00%）**

## 问题根源分析

### 问题1：信用分同步
**原代码逻辑（update-credit-score Edge Function）：**
```typescript
const updateData: any = {
  overall_score: newScore,
  creator_score: newScore,      // ❌ 错误：所有角色都设置成相同值
  publisher_score: newScore,    // ❌ 错误：所有角色都设置成相同值
  ...
};
```

**问题分析：**
- 无论用户是作为创作者还是发布者被评价，都会同时更新creator_score和publisher_score
- 导致两个角色的信用分始终保持一致
- 无法区分用户在不同角色下的表现

**数据验证：**
```sql
-- 修复前的数据
phone         | creator_score | publisher_score | overall_score
13312345678   | 86           | 86              | 86  -- 应该只有publisher_score
13678150595   | 88           | 88              | 88  -- 应该只有creator_score
```

### 问题2：百分比字段为0
**原因1：后端从未计算这些字段**
- update-credit-score函数只更新信用分，不更新百分比字段
- creator_completion_rate、creator_ontime_rate、creator_rating_rate等字段从未被赋值

**原因2：前端类型处理错误**
```typescript
// 数据库返回的是字符串类型（NUMERIC在JSON中是字符串）
creditScore.creator_completion_rate = "100.00"

// 前端直接调用.toFixed()会报错
{creditScore.creator_completion_rate.toFixed(0)}%  // ❌ 类型错误
```

## 修复方案

### 修复1：重写update-credit-score Edge Function

#### 1.1 添加user_role参数
```typescript
interface CreditChangeParams {
  user_id: string;
  task_id: string;
  user_role: 'creator' | 'publisher'; // 新增：被评价者的角色
  action_type: string;
  task_weight: number;
  description?: string;
}
```

#### 1.2 根据角色分别更新信用分
```typescript
// 根据角色选择要更新的信用分字段
const scoreField = user_role === 'creator' ? 'creator_score' : 'publisher_score';
const currentScore = creditData[scoreField] || 80;

// 计算新分数
const newScore = Math.max(0, Math.min(100, currentScore + scoreChange));

// 只更新对应角色的信用分
const updateData: any = {
  [scoreField]: newScore,  // ✅ 只更新对应角色的字段
  ...
};
```

#### 1.3 统计并更新百分比字段
```typescript
if (user_role === 'creator') {
  // 创作者统计：查询被发布者评价的记录
  const { data: creatorRatings } = await supabase
    .from('ratings')
    .select('rating, is_ontime_delivery')
    .eq('ratee_id', user_id)
    .eq('rater_role', 'publisher'); // 发布者评价创作者
  
  const totalRatings = creatorRatings?.length || 0;
  const goodRatings = creatorRatings?.filter(r => r.rating >= 4).length || 0;
  const ontimeDeliveries = creatorRatings?.filter(r => r.is_ontime_delivery === true).length || 0;
  
  taskStats = {
    creator_rating_rate: totalRatings > 0 ? (goodRatings / totalRatings * 100).toFixed(2) : '0.00',
    creator_ontime_rate: totalRatings > 0 ? (ontimeDeliveries / totalRatings * 100).toFixed(2) : '0.00',
    creator_completion_rate: '100.00',
  };
} else {
  // 发布者统计：查询被创作者评价的记录
  const { data: publisherRatings } = await supabase
    .from('ratings')
    .select('rating')
    .eq('ratee_id', user_id)
    .eq('rater_role', 'creator'); // 创作者评价发布者
  
  const totalRatings = publisherRatings?.length || 0;
  const goodRatings = publisherRatings?.filter(r => r.rating >= 4).length || 0;
  
  taskStats = {
    publisher_rating_rate: totalRatings > 0 ? (goodRatings / totalRatings * 100).toFixed(2) : '0.00',
    publisher_completion_rate: '100.00',
  };
}
```

#### 1.4 计算综合信用分
```typescript
// 如果用户既是创作者又是发布者，overall_score取两者平均值
if (creditData.creator_score && creditData.publisher_score) {
  const avgScore = user_role === 'creator'
    ? (newScore + creditData.publisher_score) / 2
    : (creditData.creator_score + newScore) / 2;
  updateData.overall_score = Math.round(avgScore);
} else {
  // 否则overall_score等于有评价的那个角色的分数
  updateData.overall_score = newScore;
}
```

### 修复2：修改submit-rating Edge Function

#### 2.1 推断被评价者角色
```typescript
// 从评价者角色推断被评价者角色
const rateeRole = rater_role === 'creator' ? 'publisher' : 'creator';
```

#### 2.2 调用update-credit-score时传递user_role
```typescript
const { error: creditError } = await supabaseClient.functions.invoke(
  'update-credit-score',
  {
    body: {
      user_id: ratee_id,
      task_id,
      user_role: rateeRole, // ✅ 传递被评价者角色
      action_type: actionType,
      task_weight: taskWeight,
      description: `收到${rating}星评价`,
    },
  }
);
```

### 修复3：批量重算历史数据

#### 3.1 创建批量重算函数
```sql
CREATE OR REPLACE FUNCTION recalculate_credit_scores_with_roles()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  user_record RECORD;
  v_creator_ratings_count INT;
  v_creator_good_ratings INT;
  v_creator_ontime_count INT;
  v_creator_score INT;
  v_creator_rating_rate NUMERIC;
  v_creator_ontime_rate NUMERIC;
  
  v_publisher_ratings_count INT;
  v_publisher_good_ratings INT;
  v_publisher_score INT;
  v_publisher_rating_rate NUMERIC;
  
  v_overall_score INT;
BEGIN
  -- 遍历所有有评价记录的用户
  FOR user_record IN 
    SELECT DISTINCT ratee_id as user_id FROM ratings
  LOOP
    -- 分别统计创作者和发布者的评价数据
    -- 计算对应的信用分和百分比
    -- 更新credit_scores表
  END LOOP;
END;
$$;
```

#### 3.2 执行批量重算
```sql
SELECT recalculate_credit_scores_with_roles();
```

### 修复4：修复前端显示逻辑

#### 4.1 正确解析NUMERIC类型
```typescript
// ❌ 错误：直接调用.toFixed()
{creditScore.creator_completion_rate.toFixed(0)}%

// ✅ 正确：先转换为数字
{parseFloat(String(creditScore.creator_completion_rate || 0)).toFixed(0)}%
```

## 修复效果验证

### 数据库验证
```sql
SELECT 
  p.phone,
  cs.creator_score,
  cs.publisher_score,
  cs.overall_score,
  cs.creator_rating_rate,
  cs.creator_ontime_rate,
  cs.publisher_rating_rate
FROM credit_scores cs
LEFT JOIN profiles p ON cs.user_id = p.id
WHERE p.phone IN ('13312345678', '13800138001', '13881862640', '13678150595', '13456713456');
```

### 修复后的数据
| 手机号 | 角色 | creator_score | publisher_score | overall_score | 好评率 | 按时率 |
|--------|------|--------------|----------------|--------------|--------|--------|
| 13312345678 | 发布者 | 80 | 86 | 86 | 发布者100% | - |
| 13456713456 | 发布者 | 80 | 90 | 90 | 发布者100% | - |
| 13678150595 | 创作者 | 88 | 80 | 88 | 创作者100% | 67% |
| 13800138001 | 创作者 | 85 | 80 | 85 | 创作者100% | 50% |
| 13881862640 | 创作者 | 84 | 80 | 84 | 创作者100% | 0% |

### 验证结果
✅ **创作者和发布者信用分已独立计算**
- 13312345678和13456713456：只有publisher_score被更新，creator_score保持默认值80
- 13678150595、13800138001、13881862640：只有creator_score被更新，publisher_score保持默认值80

✅ **百分比字段正确显示**
- 创作者好评率：100%（所有评价都是5星）
- 创作者按时率：67%、50%、0%（根据is_ontime_delivery字段计算）
- 发布者好评率：100%（所有评价都是5星）

✅ **综合信用分正确计算**
- 单角色用户：overall_score = 有评价的角色的分数
- 双角色用户：overall_score = (creator_score + publisher_score) / 2

## 信用分计算规则

### 创作者信用分
```
基础分：80分
好评加分：每个好评（4-5星）+2分
按时交付加分：每次按时交付+1分
差评扣分：每个差评（1-2星）-5分

最终分数：max(0, min(100, 基础分 + 加分 - 扣分))
```

### 发布者信用分
```
基础分：80分
好评加分：每个好评（4-5星）+2分
差评扣分：每个差评（1-2星）-5分

最终分数：max(0, min(100, 基础分 + 加分 - 扣分))
```

### 综合信用分
```
如果只有一个角色有评价：
  overall_score = 该角色的信用分

如果两个角色都有评价：
  overall_score = round((creator_score + publisher_score) / 2)
```

## 百分比计算规则

### 创作者百分比
```
好评率 = (好评数 / 总评价数) × 100%
按时率 = (按时交付数 / 总评价数) × 100%
完成率 = 100%（有评价就说明完成了）
```

### 发布者百分比
```
好评率 = (好评数 / 总评价数) × 100%
完成率 = 100%（有评价就说明完成了）
```

## 修改文件列表

### Edge Functions
1. `supabase/functions/update-credit-score/index.ts` - 完全重写
   - 添加user_role参数
   - 根据角色分别更新信用分
   - 统计并更新百分比字段
   - 简化计算逻辑

2. `supabase/functions/submit-rating/index.ts` - 添加user_role参数
   - 推断被评价者角色
   - 调用update-credit-score时传递user_role

### 数据库迁移
3. `supabase/migrations/00044_recalculate_credit_scores_with_roles_v2.sql`
   - 创建批量重算函数
   - 执行批量重算修复历史数据

### 前端组件
4. `src/components/credit/CreatorCreditCard.tsx`
   - 修复百分比字段显示逻辑
   - 使用parseFloat(String(value))转换类型

5. `src/components/credit/PublisherCreditCard.tsx`
   - 修复百分比字段显示逻辑
   - 使用parseFloat(String(value))转换类型

## 后续保障

### 新评价提交流程
1. 用户提交评价（submit-rating）
2. 保存评价记录到ratings表
3. 推断被评价者角色（从rater_role推断）
4. 调用update-credit-score，传递user_role参数
5. 根据角色分别更新对应的信用分字段
6. 统计并更新百分比字段
7. 计算综合信用分

### 监控要点
- Edge Function执行日志
- 信用分更新是否正确区分角色
- 百分比字段是否正确计算
- 用户反馈的信用分显示问题

## 技术要点

### 为什么要区分角色？
1. **公平性**：用户在不同角色下的表现可能不同
2. **准确性**：创作者和发布者的评价标准不同
3. **激励性**：分别展示两个角色的信用分，鼓励用户在两个角色都表现良好

### 为什么百分比是字符串？
- PostgreSQL的NUMERIC类型在JSON序列化时会转换为字符串
- 这是为了保持精度，避免浮点数精度丢失
- 前端需要使用parseFloat()转换为数字后再格式化

### 为什么overall_score取平均值？
- 如果用户既是创作者又是发布者，overall_score应该反映综合表现
- 取平均值是最简单公平的方式
- 未来可以根据任务数量加权平均

## 相关提交
- 6e73707 - 修复信用分系统：区分创作者和发布者角色，正确显示百分比
- 703df0e - 修复前端百分比字段显示：正确解析NUMERIC类型

## 总结

### 问题根源
1. update-credit-score函数将所有角色的信用分设置为相同值
2. 百分比字段从未被计算和更新
3. 前端类型处理错误

### 解决方案
1. 重写update-credit-score函数，根据user_role参数分别更新信用分
2. 在更新信用分时统计并更新百分比字段
3. 修复前端类型转换逻辑

### 修复效果
- ✅ 创作者和发布者信用分独立计算
- ✅ 百分比字段正确显示
- ✅ 综合信用分正确计算
- ✅ Lint检查通过
- ✅ Edge Functions已重新部署

用户刷新页面后，将看到正确的信用分和百分比数据。
