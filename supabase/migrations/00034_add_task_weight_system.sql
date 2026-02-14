-- 添加任务权重系统

-- 1. 在 tasks 表添加任务权重字段
ALTER TABLE tasks 
ADD COLUMN IF NOT EXISTS task_weight NUMERIC(10, 2) DEFAULT 1.0;

-- 2. 在 credit_scores 表添加加权信用字段
ALTER TABLE credit_scores 
ADD COLUMN IF NOT EXISTS weighted_creator_completion_rate NUMERIC(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS weighted_creator_ontime_rate NUMERIC(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS weighted_creator_rating_rate NUMERIC(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS weighted_publisher_completion_rate NUMERIC(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS weighted_publisher_rating_rate NUMERIC(5, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_task_weight_taken NUMERIC(10, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_task_weight_completed NUMERIC(10, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS total_task_weight_published NUMERIC(10, 2) DEFAULT 0;

-- 3. 添加注释
COMMENT ON COLUMN tasks.task_weight IS '任务权重（基于专区系数和预算系数计算）';
COMMENT ON COLUMN credit_scores.weighted_creator_completion_rate IS '加权创作者完成率（基于任务权重）';
COMMENT ON COLUMN credit_scores.weighted_creator_ontime_rate IS '加权创作者按时率（基于任务权重）';
COMMENT ON COLUMN credit_scores.weighted_creator_rating_rate IS '加权创作者好评率（基于任务权重）';
COMMENT ON COLUMN credit_scores.weighted_publisher_completion_rate IS '加权发布者完成率（基于任务权重）';
COMMENT ON COLUMN credit_scores.weighted_publisher_rating_rate IS '加权发布者好评率（基于任务权重）';
COMMENT ON COLUMN credit_scores.total_task_weight_taken IS '接取任务的总权重';
COMMENT ON COLUMN credit_scores.total_task_weight_completed IS '完成任务的总权重';
COMMENT ON COLUMN credit_scores.total_task_weight_published IS '发布任务的总权重';

-- 4. 创建任务权重计算函数
CREATE OR REPLACE FUNCTION calculate_task_weight(
  p_zone_type TEXT,
  p_budget NUMERIC
) RETURNS NUMERIC AS $$
DECLARE
  zone_coefficient NUMERIC;
  budget_coefficient NUMERIC;
  task_weight NUMERIC;
BEGIN
  -- 基础专区系数 (Z)
  zone_coefficient := CASE p_zone_type
    WHEN 'free' THEN 0.2          -- 免费/练手专区
    WHEN 'hundred' THEN 0.5       -- 百元专区
    WHEN 'douyin' THEN 1.0        -- 抖音专区
    WHEN 'ecommerce' THEN 1.0     -- 电商专区
    WHEN 'vlog' THEN 1.0          -- Vlog专区
    WHEN 'enterprise' THEN 1.5    -- 企业宣传专区
    WHEN 'creative' THEN 1.5      -- 创意短片专区
    ELSE 1.0                       -- 默认标准权重
  END;

  -- 预算调节系数 (B)
  IF p_budget <= 100 THEN
    budget_coefficient := p_budget / 100.0;
  ELSE
    -- B = 1 + log₁₀(预算/100)
    budget_coefficient := 1 + LOG(10, p_budget / 100.0);
  END IF;

  -- 任务最终权重 W = Z × B
  task_weight := zone_coefficient * budget_coefficient;

  -- 确保权重至少为0.1，避免权重过低
  task_weight := GREATEST(task_weight, 0.1);

  RETURN ROUND(task_weight, 2);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 5. 创建触发器函数：在插入或更新任务时自动计算权重
CREATE OR REPLACE FUNCTION update_task_weight()
RETURNS TRIGGER AS $$
BEGIN
  NEW.task_weight := calculate_task_weight(NEW.zone_type, NEW.budget);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 6. 创建触发器
DROP TRIGGER IF EXISTS trigger_update_task_weight ON tasks;
CREATE TRIGGER trigger_update_task_weight
  BEFORE INSERT OR UPDATE OF zone_type, budget ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_task_weight();

-- 7. 为现有任务计算权重
UPDATE tasks 
SET task_weight = calculate_task_weight(zone_type, budget)
WHERE task_weight IS NULL OR task_weight = 1.0;