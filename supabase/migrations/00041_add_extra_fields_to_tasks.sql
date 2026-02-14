-- 为tasks表添加extra_fields字段，用于存储专区特有字段数据
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS extra_fields JSONB DEFAULT '{}'::jsonb;

-- 添加注释
COMMENT ON COLUMN tasks.extra_fields IS '专区特有字段数据，存储各专区的额外信息（如短视频的平台账号、电商的产品类型等）';

-- 创建GIN索引以提高JSONB字段的查询性能
CREATE INDEX IF NOT EXISTS idx_tasks_extra_fields ON tasks USING GIN (extra_fields);