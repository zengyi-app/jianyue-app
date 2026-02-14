# 信用分系统重构：分离系统计算与人工调整

## 修复时间
2026-02-13

## 问题描述

用户反馈了两个关键问题：

### 问题1：调整单位混乱
- **现象**：管理员输入"加10分"，用户信用分变成了100分（应该是90分）
- **原因**：前端使用0.5分为单位（5分制），后端自动乘以20转换为100分制，导致10 * 20 = 200的错误计算

### 问题2：调整与系统计算冲突
- **现象**：无论怎么减分，用户信用分都停留在80分不变
- **原因**：人工调整直接覆盖了系统自动计算的分数，破坏了信用分的自动计算逻辑

## 新的设计方案

### 核心思路：双轨制信用分系统

```
最终显示分数 = 系统信用分 + 调整信用分
```

**系统信用分（system_score）**：
- 由系统根据用户行为自动计算
- 基于完成率、按时率、好评率等指标
- 管理员不可直接修改
- 范围：0-100分

**调整信用分（adjustment_score）**：
- 管理员手动调整的分数
- 可正可负（如 +10、-5）
- 独立存储，不影响系统计算
- 范围：-100 到 +100

### 优势

1. **逻辑清晰**：系统计算和人工干预完全分离
2. **可追溯**：可以随时查看用户的"真实"信用分和"人工调整"部分
3. **操作简单**：加10分就是+10，减10分就是-10，不需要换算
4. **不破坏自动计算**：系统继续根据用户行为更新 system_score，adjustment 保持独立

## 数据库变更

### 1. 新增字段

```sql
ALTER TABLE credit_scores 
ADD COLUMN IF NOT EXISTS creator_adjustment INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS publisher_adjustment INTEGER DEFAULT 0;
```

**字段说明**：
- `creator_adjustment`：创作者调整信用分（整数，可正可负）
- `publisher_adjustment`：发布者调整信用分（整数，可正可负）

### 2. 字段注释

```sql
COMMENT ON COLUMN credit_scores.creator_score IS '系统自动计算的创作者基础信用分（0-100）';
COMMENT ON COLUMN credit_scores.publisher_score IS '系统自动计算的发布者基础信用分（0-100）';
COMMENT ON COLUMN credit_scores.creator_adjustment IS '管理员手动调整的创作者信用分（可正可负）';
COMMENT ON COLUMN credit_scores.publisher_adjustment IS '管理员手动调整的发布者信用分（可正可负）';
```

### 3. 重写 adjust_user_credit 函数

**新逻辑**：
```sql
CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment integer, -- 直接的整数调整，如 +10 或 -10
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_adjustment INTEGER;
  v_new_adjustment INTEGER;
  v_system_score INTEGER;
  v_old_final_score INTEGER;
  v_new_final_score INTEGER;
BEGIN
  -- 权限检查
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 确保用户有 credit_scores 记录
  INSERT INTO credit_scores (user_id, creator_score, publisher_score, creator_adjustment, publisher_adjustment, updated_at)
  VALUES (p_user_id, 80, 80, 0, 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  -- 获取当前数据
  SELECT 
    CASE WHEN p_rating_type = 'publisher' THEN publisher_score ELSE creator_score END,
    CASE WHEN p_rating_type = 'publisher' THEN publisher_adjustment ELSE creator_adjustment END
  INTO v_system_score, v_current_adjustment
  FROM credit_scores
  WHERE user_id = p_user_id;

  -- 计算新的调整分数（累加）
  v_new_adjustment := v_current_adjustment + p_adjustment;
  
  -- 计算最终分数（用于日志展示）
  v_old_final_score := v_system_score + v_current_adjustment;
  v_new_final_score := v_system_score + v_new_adjustment;

  -- 更新调整分数
  IF p_rating_type = 'publisher' THEN
    UPDATE credit_scores 
    SET publisher_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  ELSE
    UPDATE credit_scores 
    SET creator_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  END IF;

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'adjust_credit',
    'user',
    p_user_id,
    jsonb_build_object(
      'rating_type', p_rating_type,
      'adjustment', p_adjustment,
      'system_score', v_system_score,
      'old_adjustment', v_current_adjustment,
      'new_adjustment', v_new_adjustment,
      'old_final_score', v_old_final_score,
      'new_final_score', v_new_final_score,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$$;
```

**关键变化**：
1. 参数类型从 `numeric` 改为 `integer`
2. 不再修改 `creator_score` 或 `publisher_score`
3. 只修改 `creator_adjustment` 或 `publisher_adjustment`
4. 调整是累加的：`v_new_adjustment := v_current_adjustment + p_adjustment`
5. 日志记录了完整的前后对比

### 4. 修改查询函数

所有返回信用分的函数都需要修改为：

```sql
-- 最终分数 = 系统分数 + 调整分数，然后转换为5分制
COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC / 20.0, 4.0) as creator_rating
```

**涉及的函数**：
- `get_users_list`
- `get_user_detail`
- 其他所有返回信用分的查询

## 前端变更

### 1. 类型定义更新

```typescript
// src/types/types.ts
export interface CreditScore {
  user_id: string;
  creator_score: number; // 系统自动计算的创作者基础信用分（0-100）
  publisher_score: number; // 系统自动计算的发布者基础信用分（0-100）
  creator_adjustment?: number; // 创作者调整信用分（可正可负）
  publisher_adjustment?: number; // 发布者调整信用分（可正可负）
  // ... 其他字段
}
```

### 2. 信用卡片组件更新

```typescript
// src/components/credit/CreatorCreditCard.tsx
// 最终分数 = 系统分数 + 调整分数
const creatorScore = hasCreatorData 
  ? ((creditScore.creator_score || 80) + (creditScore.creator_adjustment || 0))
  : 80;
```

**修改的组件**：
- `CreatorCreditCard.tsx`
- `PublisherCreditCard.tsx`

### 3. AuthContext 更新

```typescript
// src/contexts/AuthContext.tsx
export async function getProfile(userId: string): Promise<Profile | null> {
  // ... 获取 profiles 数据
  
  // 实时获取信用分并转换为5分制（系统分数 + 调整分数）
  const { data: creditData } = await supabase
    .from('credit_scores')
    .select('creator_score, publisher_score, creator_adjustment, publisher_adjustment')
    .eq('user_id', userId)
    .maybeSingle();
  
  const creatorFinalScore = creditData 
    ? (creditData.creator_score + (creditData.creator_adjustment || 0))
    : 80;
  const publisherFinalScore = creditData 
    ? (creditData.publisher_score + (creditData.publisher_adjustment || 0))
    : 80;
  
  return {
    ...data,
    creator_rating: creatorFinalScore / 20.0, // 转换为5分制
    publisher_rating: publisherFinalScore / 20.0,
  } as Profile;
}
```

### 4. 管理后台调整界面重构

**旧界面**（5分制，0.5为单位）：
```tsx
<Button onClick={() => setCreditAdjustment((v) => v - 0.5)}>-0.5</Button>
<span>{creditAdjustment.toFixed(1)} 分</span>
<Button onClick={() => setCreditAdjustment((v) => v + 0.5)}>+0.5</Button>
```

**新界面**（100分制，整数）：
```tsx
<Button onClick={() => setCreditAdjustment((v) => v - 10)}>-10</Button>
<Button onClick={() => setCreditAdjustment((v) => v - 5)}>-5</Button>
<Button onClick={() => setCreditAdjustment((v) => v - 1)}>-1</Button>
<Input 
  type="number" 
  value={creditAdjustment}
  onChange={(e) => {
    const val = parseInt(e.target.value) || 0;
    setCreditAdjustment(Math.max(-100, Math.min(100, val)));
  }}
/>
<Button onClick={() => setCreditAdjustment((v) => v + 1)}>+1</Button>
<Button onClick={() => setCreditAdjustment((v) => v + 5)}>+5</Button>
<Button onClick={() => setCreditAdjustment((v) => v + 10)}>+10</Button>
```

**关键变化**：
1. 调整范围从 -10~+10（5分制）改为 -100~+100（100分制）
2. 快捷按钮从 ±0.5 改为 ±1、±5、±10
3. 增加了手动输入框，支持任意整数
4. 说明文字更新为"直接作用于100分制信用分"

## 使用示例

### 场景1：用户表现优秀，给予奖励

**操作**：
- 系统分数：80分（系统自动计算）
- 管理员操作：+10分
- 调整分数：0 + 10 = 10
- 最终显示：80 + 10 = 90分（4.5分）

### 场景2：用户违规，扣除信用分

**操作**：
- 系统分数：85分（系统自动计算）
- 管理员操作：-15分
- 调整分数：0 + (-15) = -15
- 最终显示：85 + (-15) = 70分（3.5分）

### 场景3：多次调整

**第一次调整**：
- 系统分数：80分
- 管理员操作：+5分
- 调整分数：0 + 5 = 5
- 最终显示：80 + 5 = 85分

**第二次调整**：
- 系统分数：80分（未变）
- 管理员操作：-3分
- 调整分数：5 + (-3) = 2
- 最终显示：80 + 2 = 82分

**第三次调整**：
- 系统分数：82分（系统自动更新了）
- 管理员操作：+10分
- 调整分数：2 + 10 = 12
- 最终显示：82 + 12 = 94分

## 数据流程图

### 旧系统（有问题）

```
用户行为 → 系统计算 → creator_score (80)
                              ↓
管理员调整 (+10) → 直接覆盖 → creator_score (90)
                              ↓
用户行为 → 系统重新计算 → creator_score (80) ❌ 调整丢失
```

### 新系统（正确）

```
用户行为 → 系统计算 → creator_score (80)
                              ↓
                         creator_adjustment (0)
                              ↓
                    最终显示：80 + 0 = 80

管理员调整 (+10) → 累加 → creator_adjustment (10)
                              ↓
                    最终显示：80 + 10 = 90

用户行为 → 系统重新计算 → creator_score (85)
                              ↓
                         creator_adjustment (10) ✅ 保持不变
                              ↓
                    最终显示：85 + 10 = 95
```

## 操作日志示例

```json
{
  "rating_type": "creator",
  "adjustment": 10,
  "system_score": 80,
  "old_adjustment": 0,
  "new_adjustment": 10,
  "old_final_score": 80,
  "new_final_score": 90,
  "reason": "用户表现优秀，给予奖励"
}
```

**日志字段说明**：
- `adjustment`：本次调整的分数（+10）
- `system_score`：系统自动计算的分数（80）
- `old_adjustment`：调整前的累计调整分数（0）
- `new_adjustment`：调整后的累计调整分数（10）
- `old_final_score`：调整前的最终分数（80）
- `new_final_score`：调整后的最终分数（90）

## 测试验证

### 测试场景1：基础调整

**初始状态**：
- 系统分数：80
- 调整分数：0
- 最终分数：80

**操作**：管理员调整 +10

**预期结果**：
- 系统分数：80（不变）
- 调整分数：10
- 最终分数：90

**SQL验证**：
```sql
SELECT 
  creator_score,
  creator_adjustment,
  (creator_score + creator_adjustment) as final_score
FROM credit_scores
WHERE user_id = '...';
```

### 测试场景2：累加调整

**初始状态**：
- 系统分数：80
- 调整分数：10
- 最终分数：90

**操作**：管理员调整 -5

**预期结果**：
- 系统分数：80（不变）
- 调整分数：5（10 + (-5)）
- 最终分数：85

### 测试场景3：系统自动更新不影响调整

**初始状态**：
- 系统分数：80
- 调整分数：10
- 最终分数：90

**系统事件**：用户完成任务，系统重新计算信用分

**结果**：
- 系统分数：85（系统更新）
- 调整分数：10（保持不变）
- 最终分数：95

## 修改的文件清单

### 数据库
- `supabase/migrations/*_add_credit_adjustment_fields_and_refactor_logic.sql`

### 前端
- `src/types/types.ts` - 更新 CreditScore 接口
- `src/contexts/AuthContext.tsx` - 更新 getProfile 函数
- `src/components/credit/CreatorCreditCard.tsx` - 更新分数计算逻辑
- `src/components/credit/PublisherCreditCard.tsx` - 更新分数计算逻辑
- `src/pages/admin/AdminUserDetailPage.tsx` - 重构调整界面

### API
- `src/db/admin.ts` - adjustUserCredit 函数（前端调用，无需修改）

## 向后兼容性

### 旧数据处理

对于已有的用户数据：
- `creator_adjustment` 和 `publisher_adjustment` 默认为 0
- 不影响现有的系统分数
- 最终显示分数 = 系统分数 + 0 = 系统分数（与之前一致）

### 迁移策略

无需数据迁移，新字段有默认值：
```sql
ADD COLUMN IF NOT EXISTS creator_adjustment INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS publisher_adjustment INTEGER DEFAULT 0;
```

## 注意事项

### 1. 调整分数的边界

虽然 `adjustment` 字段本身没有范围限制（可以是任意整数），但前端限制了输入范围：
- 单次调整：-100 到 +100
- 累计调整：理论上无限制

**建议**：
- 如果需要限制累计调整的范围，可以在数据库函数中添加检查
- 例如：`v_new_adjustment := GREATEST(-100, LEAST(100, v_current_adjustment + p_adjustment))`

### 2. 最终分数的显示

最终分数可能超出 0-100 的范围：
- 系统分数：0-100
- 调整分数：可正可负
- 最终分数：可能 <0 或 >100

**处理方式**：
- 前端显示时可以限制在 0-100 范围内
- 或者允许超出范围，作为特殊标记（如"超级用户"或"严重违规"）

### 3. 5分制转换

前端显示时需要转换为5分制：
```typescript
const rating = finalScore / 20.0; // 100分制 → 5分制
```

**示例**：
- 100分 → 5.0分
- 90分 → 4.5分
- 80分 → 4.0分
- 0分 → 0.0分

## 总结

通过引入"双轨制"信用分系统，我们成功解决了以下问题：

1. ✅ **调整单位清晰**：直接使用整数，加10分就是+10，不需要换算
2. ✅ **逻辑分离**：系统计算和人工调整完全独立，互不干扰
3. ✅ **可追溯性**：可以随时查看系统分数和调整分数
4. ✅ **操作简单**：管理员界面直观，支持快捷按钮和手动输入
5. ✅ **向后兼容**：旧数据无需迁移，新字段有默认值

**核心公式**：
```
最终显示分数 = 系统信用分 + 调整信用分
```

这个设计确保了系统的自动计算逻辑不会被人工干预破坏，同时又给予了管理员足够的灵活性来处理特殊情况。
