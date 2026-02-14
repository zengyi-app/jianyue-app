-- 第一阶段：基础信用分系统优化

-- 1. 更新配置参数
UPDATE credit_config SET config_value = 80, description = '新用户初始信用分（优化后）' WHERE config_key = 'initial_score';
UPDATE credit_config SET config_value = 1.5, description = '完成任务加分系数（优化后）' WHERE config_key = 'task_completed_multiplier';
UPDATE credit_config SET config_value = 2.0, description = '好评加分系数（优化后，提高好评价值）' WHERE config_key = 'good_rating_multiplier';
UPDATE credit_config SET config_value = 1.0, description = '超时交付扣分系数（优化后，温和化）' WHERE config_key = 'overtime_delivery_multiplier';
UPDATE credit_config SET config_value = 5.0, description = '差评固定扣分（优化后，与金额脱钩）' WHERE config_key = 'bad_rating_multiplier';
UPDATE credit_config SET config_value = 2.0, description = '创作者取消扣分系数（优化后，温和化）' WHERE config_key = 'creator_cancel_multiplier';

-- 2. 新手缓冲期调整
UPDATE credit_config SET config_value = 3, description = '新手缓冲期任务数（优化后，减少到3个）' WHERE config_key = 'newbie_task_threshold';
UPDATE credit_config SET config_value = 1.5, description = '新手缓冲期加减分系数（优化后，加速建立信用）' WHERE config_key = 'newbie_multiplier';

-- 3. 新增配置：分数修复机制
INSERT INTO credit_config (config_key, config_value, description) VALUES
  ('score_recovery_enabled', 1, '是否启用分数修复机制（1=启用，0=禁用）'),
  ('score_recovery_good_rating_count', 2, '分数修复所需连续好评次数'),
  ('score_recovery_percentage', 0.5, '分数修复返还比例（50%）')
ON CONFLICT (config_key) DO UPDATE SET
  config_value = EXCLUDED.config_value,
  description = EXCLUDED.description,
  updated_at = NOW();

-- 4. 新增配置：分数衰减机制
INSERT INTO credit_config (config_key, config_value, description) VALUES
  ('score_decay_enabled', 1, '是否启用分数衰减机制（1=启用，0=禁用）'),
  ('score_decay_inactive_days', 90, '触发衰减的不活跃天数'),
  ('score_decay_per_month', 1, '每月衰减分数')
ON CONFLICT (config_key) DO UPDATE SET
  config_value = EXCLUDED.config_value,
  description = EXCLUDED.description,
  updated_at = NOW();

-- 5. 新增配置：移除边际增长递减和扣分权重强化
INSERT INTO credit_config (config_key, config_value, description) VALUES
  ('marginal_decrease_enabled', 0, '是否启用边际增长递减（1=启用，0=禁用）'),
  ('deduction_enhancement_enabled', 0, '是否启用扣分权重强化（1=启用，0=禁用）')
ON CONFLICT (config_key) DO UPDATE SET
  config_value = EXCLUDED.config_value,
  description = EXCLUDED.description,
  updated_at = NOW();

-- 6. 在credit_scores表中添加字段用于分数修复机制
ALTER TABLE credit_scores ADD COLUMN IF NOT EXISTS consecutive_good_ratings_after_bad INTEGER DEFAULT 0;
ALTER TABLE credit_scores ADD COLUMN IF NOT EXISTS last_bad_rating_deduction DECIMAL(10, 2) DEFAULT 0;
ALTER TABLE credit_scores ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

COMMENT ON COLUMN credit_scores.consecutive_good_ratings_after_bad IS '收到差评后的连续好评次数（用于分数修复）';
COMMENT ON COLUMN credit_scores.last_bad_rating_deduction IS '最近一次差评扣分金额（用于分数修复）';
COMMENT ON COLUMN credit_scores.last_active_at IS '最后活跃时间（用于分数衰减）';

-- 7. 重置所有用户信用分为80分（新的初始分）
UPDATE credit_scores SET
  overall_score = 80,
  creator_score = 80,
  publisher_score = 80,
  consecutive_good_ratings_after_bad = 0,
  last_bad_rating_deduction = 0,
  last_active_at = NOW(),
  updated_at = NOW();

-- 8. 创建函数：检查并应用分数修复
CREATE OR REPLACE FUNCTION check_and_apply_score_recovery(p_user_id UUID)
RETURNS VOID AS $$
DECLARE
  v_consecutive_good_ratings INTEGER;
  v_last_bad_rating_deduction DECIMAL(10, 2);
  v_required_count INTEGER;
  v_recovery_percentage DECIMAL(10, 4);
  v_recovery_amount DECIMAL(10, 2);
  v_current_score DECIMAL(10, 2);
  v_new_score DECIMAL(10, 2);
BEGIN
  -- 获取配置
  SELECT config_value INTO v_required_count FROM credit_config WHERE config_key = 'score_recovery_good_rating_count';
  SELECT config_value INTO v_recovery_percentage FROM credit_config WHERE config_key = 'score_recovery_percentage';
  
  -- 获取用户当前状态
  SELECT 
    consecutive_good_ratings_after_bad,
    last_bad_rating_deduction,
    overall_score
  INTO 
    v_consecutive_good_ratings,
    v_last_bad_rating_deduction,
    v_current_score
  FROM credit_scores
  WHERE user_id = p_user_id;
  
  -- 检查是否满足分数修复条件
  IF v_consecutive_good_ratings >= v_required_count AND v_last_bad_rating_deduction > 0 THEN
    -- 计算返还金额
    v_recovery_amount := v_last_bad_rating_deduction * v_recovery_percentage;
    v_new_score := LEAST(100, v_current_score + v_recovery_amount);
    
    -- 更新信用分
    UPDATE credit_scores SET
      overall_score = v_new_score,
      creator_score = v_new_score,
      publisher_score = v_new_score,
      consecutive_good_ratings_after_bad = 0,
      last_bad_rating_deduction = 0,
      updated_at = NOW()
    WHERE user_id = p_user_id;
    
    -- 记录分数修复历史
    INSERT INTO credit_history (
      user_id,
      task_id,
      action_type,
      task_weight,
      base_score_change,
      adjustment_factor,
      actual_score_change,
      score_before,
      score_after,
      description
    ) VALUES (
      p_user_id,
      NULL,
      'score_recovery',
      NULL,
      v_recovery_amount,
      1.0,
      v_recovery_amount,
      v_current_score,
      v_new_score,
      '分数修复：连续' || v_required_count || '次好评，返还50%差评扣分'
    );
  END IF;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION check_and_apply_score_recovery IS '检查并应用分数修复机制：差评扣分后，连续2次好评可返还50%所扣分数';