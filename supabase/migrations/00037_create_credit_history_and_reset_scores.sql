-- 创建信用分变动历史表
CREATE TABLE IF NOT EXISTS credit_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  task_weight DECIMAL(10, 2),
  base_score_change DECIMAL(10, 2) NOT NULL,
  adjustment_factor DECIMAL(10, 4) DEFAULT 1.0,
  actual_score_change DECIMAL(10, 2) NOT NULL,
  score_before DECIMAL(10, 2) NOT NULL,
  score_after DECIMAL(10, 2) NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_credit_history_user_id ON credit_history(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_history_task_id ON credit_history(task_id);
CREATE INDEX IF NOT EXISTS idx_credit_history_created_at ON credit_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_history_user_created ON credit_history(user_id, created_at DESC);

-- 创建信用分配置表
CREATE TABLE IF NOT EXISTS credit_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key TEXT UNIQUE NOT NULL,
  config_value DECIMAL(10, 4) NOT NULL,
  description TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 插入默认配置
INSERT INTO credit_config (config_key, config_value, description) VALUES
  ('base_amount', 150, '基准金额（元）'),
  ('initial_score', 70, '新用户初始信用分'),
  ('task_completed_multiplier', 2.0, '完成任务加分系数'),
  ('ontime_delivery_multiplier', 1.0, '按时交付加分系数'),
  ('good_rating_multiplier', 1.5, '好评加分系数'),
  ('overtime_delivery_multiplier', 1.5, '超时交付扣分系数'),
  ('bad_rating_multiplier', 4.0, '差评扣分系数'),
  ('creator_cancel_multiplier', 3.0, '创作者取消扣分系数'),
  ('publisher_cancel_multiplier', 1.0, '发布者取消扣分系数'),
  ('newbie_task_threshold', 5, '新手缓冲期任务数'),
  ('newbie_multiplier', 0.5, '新手缓冲期加减分系数'),
  ('deduction_threshold_low', 70, '扣分强化低阈值'),
  ('deduction_threshold_high', 80, '扣分强化高阈值'),
  ('deduction_factor_low', 0.8, '低分扣分系数'),
  ('deduction_factor_normal', 1.0, '正常扣分系数'),
  ('deduction_factor_high', 1.2, '高分扣分系数')
ON CONFLICT (config_key) DO UPDATE SET
  config_value = EXCLUDED.config_value,
  updated_at = NOW();

-- 在users表中添加completed_tasks_count字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS completed_tasks_count INTEGER DEFAULT 0;

-- 重置所有用户的信用分为70分
UPDATE credit_scores SET
  overall_score = 70,
  creator_score = 70,
  publisher_score = 70,
  updated_at = NOW();

-- 重置users表中的completed_tasks_count
UPDATE users SET completed_tasks_count = (
  SELECT COUNT(*)
  FROM tasks
  WHERE (tasks.selected_creator_id = users.id OR tasks.publisher_id = users.id)
    AND tasks.status = 'completed'
);

-- 创建RLS策略
ALTER TABLE credit_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credit history"
  ON credit_history FOR SELECT
  USING (auth.uid() = user_id);

ALTER TABLE credit_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view credit config"
  ON credit_config FOR SELECT
  USING (true);