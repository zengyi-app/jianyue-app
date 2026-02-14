-- 添加按时交付相关字段

-- 1. 在 tasks 表添加作品提交时间字段
ALTER TABLE tasks 
ADD COLUMN IF NOT EXISTS work_submitted_at TIMESTAMPTZ;

-- 2. 在 ratings 表添加发布者标记的"准时交付"字段
ALTER TABLE ratings 
ADD COLUMN IF NOT EXISTS is_ontime_delivery BOOLEAN DEFAULT NULL;

-- 添加注释
COMMENT ON COLUMN tasks.work_submitted_at IS '创作者提交作品的时间';
COMMENT ON COLUMN ratings.is_ontime_delivery IS '发布者评价时标记是否准时交付（仅发布者评价创作者时使用）';