-- 创建评价表
CREATE TABLE IF NOT EXISTS ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ratee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rater_role text NOT NULL CHECK (rater_role IN ('creator', 'publisher')),
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamp with time zone DEFAULT now()
);

-- 创建信用分表
CREATE TABLE IF NOT EXISTS credit_scores (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  overall_score integer NOT NULL DEFAULT 80 CHECK (overall_score >= 0 AND overall_score <= 100),
  creator_completion_rate numeric(5,2) DEFAULT 0,
  creator_ontime_rate numeric(5,2) DEFAULT 0,
  creator_rating_rate numeric(5,2) DEFAULT 0,
  publisher_completion_rate numeric(5,2) DEFAULT 0,
  publisher_rating_rate numeric(5,2) DEFAULT 0,
  total_tasks_taken integer DEFAULT 0,
  total_tasks_completed integer DEFAULT 0,
  total_tasks_published integer DEFAULT 0,
  total_good_ratings integer DEFAULT 0,
  total_bad_ratings integer DEFAULT 0,
  consecutive_good_ratings integer DEFAULT 0,
  consecutive_ontime_deliveries integer DEFAULT 0,
  updated_at timestamp with time zone DEFAULT now()
);

-- 创建信用历史表
CREATE TABLE IF NOT EXISTS credit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score_change integer NOT NULL,
  reason text NOT NULL,
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  created_at timestamp with time zone DEFAULT now()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_ratings_task_id ON ratings(task_id);
CREATE INDEX IF NOT EXISTS idx_ratings_rater_id ON ratings(rater_id);
CREATE INDEX IF NOT EXISTS idx_ratings_ratee_id ON ratings(ratee_id);
CREATE INDEX IF NOT EXISTS idx_credit_history_user_id ON credit_history(user_id);
CREATE INDEX IF NOT EXISTS idx_credit_history_created_at ON credit_history(created_at DESC);

-- 为新用户自动创建信用分记录的触发器
CREATE OR REPLACE FUNCTION create_credit_score_for_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO credit_scores (user_id, overall_score)
  VALUES (NEW.id, 80)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_create_credit_score
AFTER INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION create_credit_score_for_new_user();

-- 启用 RLS
ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_history ENABLE ROW LEVEL SECURITY;

-- ratings 表的 RLS 策略
CREATE POLICY "用户可以查看自己相关的评价"
ON ratings FOR SELECT
USING (auth.uid() = rater_id OR auth.uid() = ratee_id);

CREATE POLICY "用户可以创建评价"
ON ratings FOR INSERT
WITH CHECK (auth.uid() = rater_id);

-- credit_scores 表的 RLS 策略
CREATE POLICY "所有人可以查看信用分"
ON credit_scores FOR SELECT
USING (true);

CREATE POLICY "只有系统可以更新信用分"
ON credit_scores FOR UPDATE
USING (false);

-- credit_history 表的 RLS 策略
CREATE POLICY "用户可以查看自己的信用历史"
ON credit_history FOR SELECT
USING (auth.uid() = user_id);

COMMENT ON TABLE ratings IS '评价表：存储任务完成后的双向评价';
COMMENT ON TABLE credit_scores IS '信用分表：存储用户的综合信用分和各项指标';
COMMENT ON TABLE credit_history IS '信用历史表：记录信用分的变化历史';