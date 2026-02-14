-- 添加约定完成时间字段到 tasks 表
-- 存储小时数，用于计算按时率

ALTER TABLE tasks
ADD COLUMN expected_completion_hours INTEGER;

COMMENT ON COLUMN tasks.expected_completion_hours IS '约定完成时间（小时数），用于信用系统按时率计算';
