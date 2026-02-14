-- 添加任务确认字段
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS publisher_confirmed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS creator_confirmed BOOLEAN DEFAULT false;

-- 添加注释
COMMENT ON COLUMN tasks.publisher_confirmed IS '发布者确认收到作品';
COMMENT ON COLUMN tasks.creator_confirmed IS '创作者确认完成任务';
