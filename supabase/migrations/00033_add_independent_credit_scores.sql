-- 添加独立的创作者和发布者信用分字段

-- 1. 添加创作者信用分字段
ALTER TABLE credit_scores 
ADD COLUMN IF NOT EXISTS creator_score INTEGER DEFAULT 80;

-- 2. 添加发布者信用分字段
ALTER TABLE credit_scores 
ADD COLUMN IF NOT EXISTS publisher_score INTEGER DEFAULT 80;

-- 3. 添加注释
COMMENT ON COLUMN credit_scores.creator_score IS '创作者信用分（0-100），独立计算';
COMMENT ON COLUMN credit_scores.publisher_score IS '发布者信用分（0-100），独立计算';
COMMENT ON COLUMN credit_scores.overall_score IS '综合信用分（0-100），仅作参考，不影响独立分数';

-- 4. 为现有数据初始化分数（使用 overall_score 作为初始值）
UPDATE credit_scores 
SET 
  creator_score = overall_score,
  publisher_score = overall_score
WHERE creator_score IS NULL OR publisher_score IS NULL;