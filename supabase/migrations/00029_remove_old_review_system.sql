-- 删除旧的评价系统（reviews 表）
-- 统一使用新的信用系统（ratings + credit_scores）

-- 1. 备份 reviews 表（可选，开发阶段可跳过）
-- CREATE TABLE reviews_backup AS SELECT * FROM reviews;

-- 2. 删除 reviews 表的外键约束和索引
DROP INDEX IF EXISTS idx_reviews_task_id;
DROP INDEX IF EXISTS idx_reviews_reviewer_id;
DROP INDEX IF EXISTS idx_reviews_reviewee_id;

-- 3. 删除 reviews 表
DROP TABLE IF EXISTS reviews CASCADE;

-- 4. 清理相关的 RLS 策略（如果有）
-- 注意：由于表已删除，策略会自动删除

-- 5. 添加注释说明
COMMENT ON TABLE ratings IS '评价表 - 新信用系统，替代旧的 reviews 表';
COMMENT ON TABLE credit_scores IS '信用分表 - 新信用系统，基于 ratings 表计算';
