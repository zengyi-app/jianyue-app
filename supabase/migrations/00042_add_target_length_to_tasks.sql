-- 为tasks表添加target_length字段，作为所有任务的通用字段
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS target_length TEXT;

-- 添加注释
COMMENT ON COLUMN tasks.target_length IS '目标时长，所有任务的通用必填字段（如：30秒以内、1-2分钟、2-5分钟、5-10分钟、10分钟以上）';

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_tasks_target_length ON tasks(target_length);