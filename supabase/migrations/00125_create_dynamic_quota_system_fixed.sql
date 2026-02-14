
-- ==================== 动态信用额度系统 ====================
-- 核心目标：基于信用分分配额度点，基于任务金额消耗额度点

-- 1. 在 profiles 表添加额度点字段
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS credit_quota_points INTEGER DEFAULT 3,
ADD COLUMN IF NOT EXISTS quota_points_used INTEGER DEFAULT 0;

COMMENT ON COLUMN profiles.credit_quota_points IS '用户当前可用额度点（基于信用分动态分配）';
COMMENT ON COLUMN profiles.quota_points_used IS '用户当前已使用的额度点';

-- 2. 在 tasks 表添加额度点消耗字段
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS quota_points_cost INTEGER DEFAULT 1;

COMMENT ON COLUMN tasks.quota_points_cost IS '任务消耗的额度点（基于任务金额计算）';

-- 3. 创建额度规则配置表
CREATE TABLE IF NOT EXISTS quota_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_type TEXT NOT NULL, -- 'credit_quota' 或 'task_cost'
  min_value DECIMAL(10, 2) NOT NULL, -- 最小值（信用分或金额）
  max_value DECIMAL(10, 2), -- 最大值（NULL 表示无上限）
  points INTEGER NOT NULL, -- 分配的点数或消耗的点数
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE quota_rules IS '额度规则配置表，用于后台管理动态调整';

-- 4. 插入默认额度规则

-- 信用分 → 额度点规则
INSERT INTO quota_rules (rule_type, min_value, max_value, points, description) VALUES
('credit_quota', 0, 74.99, 1, '信用分小于75：分配1点额度'),
('credit_quota', 75, 89.99, 3, '信用分75-89：分配3点额度'),
('credit_quota', 90, 94.99, 5, '信用分90-94：分配5点额度'),
('credit_quota', 95, 100, 8, '信用分≥95：分配8点额度');

-- 任务金额 → 消耗点规则
INSERT INTO quota_rules (rule_type, min_value, max_value, points, description) VALUES
('task_cost', 0, 0, 0, '免费任务：消耗0点（关键规则）'),
('task_cost', 0.01, 100, 1, '0-100元任务：消耗1点'),
('task_cost', 100.01, 500, 2, '100-500元任务：消耗2点'),
('task_cost', 500.01, 2000, 3, '500-2000元任务：消耗3点'),
('task_cost', 2000.01, NULL, 4, '>2000元任务：消耗4点');

-- 5. 创建计算用户额度点的函数
CREATE OR REPLACE FUNCTION calculate_user_quota_points(user_credit_score DECIMAL)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  quota_points INTEGER;
BEGIN
  -- 根据信用分查询对应的额度点
  SELECT points INTO quota_points
  FROM quota_rules
  WHERE rule_type = 'credit_quota'
    AND is_active = true
    AND user_credit_score >= min_value
    AND (max_value IS NULL OR user_credit_score <= max_value)
  ORDER BY min_value DESC
  LIMIT 1;
  
  -- 如果没有匹配规则，返回默认值3
  RETURN COALESCE(quota_points, 3);
END;
$$;

COMMENT ON FUNCTION calculate_user_quota_points IS '根据用户信用分计算应分配的额度点';

-- 6. 创建计算任务消耗点的函数
CREATE OR REPLACE FUNCTION calculate_task_quota_cost(task_budget DECIMAL)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  cost_points INTEGER;
BEGIN
  -- 根据任务金额查询对应的消耗点
  SELECT points INTO cost_points
  FROM quota_rules
  WHERE rule_type = 'task_cost'
    AND is_active = true
    AND task_budget >= min_value
    AND (max_value IS NULL OR task_budget <= max_value)
  ORDER BY min_value DESC
  LIMIT 1;
  
  -- 如果没有匹配规则，返回默认值1
  RETURN COALESCE(cost_points, 1);
END;
$$;

COMMENT ON FUNCTION calculate_task_quota_cost IS '根据任务金额计算消耗的额度点';

-- 7. 创建信用分变化时更新额度点的函数
CREATE OR REPLACE FUNCTION update_user_quota_points_on_credit_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  new_quota_points INTEGER;
BEGIN
  -- 计算新的额度点
  new_quota_points := calculate_user_quota_points(NEW.overall_score);
  
  -- 更新用户额度点
  UPDATE profiles
  SET credit_quota_points = new_quota_points
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$;

-- 8. 创建触发器：信用分变化时自动更新额度点
DROP TRIGGER IF EXISTS trigger_update_quota_on_credit_change ON credit_scores;

CREATE TRIGGER trigger_update_quota_on_credit_change
AFTER UPDATE OF overall_score ON credit_scores
FOR EACH ROW
WHEN (OLD.overall_score IS DISTINCT FROM NEW.overall_score)
EXECUTE FUNCTION update_user_quota_points_on_credit_change();

-- 9. 创建任务发布时自动计算消耗点的函数
CREATE OR REPLACE FUNCTION set_task_quota_cost()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 计算任务消耗点
  NEW.quota_points_cost := calculate_task_quota_cost(NEW.budget);
  
  RETURN NEW;
END;
$$;

-- 10. 创建触发器：任务发布/修改预算时自动计算消耗点
DROP TRIGGER IF EXISTS trigger_set_task_quota_cost ON tasks;

CREATE TRIGGER trigger_set_task_quota_cost
BEFORE INSERT OR UPDATE OF budget ON tasks
FOR EACH ROW
EXECUTE FUNCTION set_task_quota_cost();

-- 11. 初始化现有用户的额度点
UPDATE profiles p
SET credit_quota_points = calculate_user_quota_points(
  COALESCE((SELECT overall_score FROM credit_scores WHERE user_id = p.id), 80)
);

-- 12. 初始化现有任务的消耗点
UPDATE tasks
SET quota_points_cost = calculate_task_quota_cost(budget);

-- 13. 创建 RLS 策略：允许用户查看额度规则
ALTER TABLE quota_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可以查看激活的额度规则"
ON quota_rules
FOR SELECT
TO public
USING (is_active = true);

CREATE POLICY "管理员可以管理额度规则"
ON quota_rules
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM platform_admins
    WHERE mobile = (SELECT phone FROM profiles WHERE id = auth.uid())
      AND is_active = true
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM platform_admins
    WHERE mobile = (SELECT phone FROM profiles WHERE id = auth.uid())
      AND is_active = true
  )
);

COMMENT ON TABLE quota_rules IS '额度规则配置表：支持后台动态调整信用分→额度点、任务金额→消耗点的映射规则';
