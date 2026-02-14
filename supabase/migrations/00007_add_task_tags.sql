-- 添加任务类型标签字段
ALTER TABLE tasks ADD COLUMN tags text[] DEFAULT '{}';

-- 添加注释
COMMENT ON COLUMN tasks.tags IS '任务类型标签，最多5个';

-- 添加检查约束，确保最多5个标签
ALTER TABLE tasks ADD CONSTRAINT tasks_tags_max_length CHECK (array_length(tags, 1) IS NULL OR array_length(tags, 1) <= 5);
