-- 将约定完成时间改为必填项
-- 步骤1：给现有NULL值设置默认值（168小时=1周）
UPDATE tasks
SET expected_completion_hours = 168
WHERE expected_completion_hours IS NULL;

-- 步骤2：将字段改为NOT NULL，并设置默认值
ALTER TABLE tasks
ALTER COLUMN expected_completion_hours SET NOT NULL,
ALTER COLUMN expected_completion_hours SET DEFAULT 168;

-- 添加注释
COMMENT ON COLUMN tasks.expected_completion_hours IS '约定完成时间（小时），必填字段，默认168小时（1周）';