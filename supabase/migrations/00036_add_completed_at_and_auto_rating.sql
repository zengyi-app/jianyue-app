-- 添加任务完成时间字段
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;

-- 为已完成的任务设置完成时间（使用updated_at作为初始值）
UPDATE tasks 
SET completed_at = updated_at 
WHERE status = 'completed' AND completed_at IS NULL;

-- 创建触发器函数：当任务状态变为completed时，自动设置completed_at
CREATE OR REPLACE FUNCTION set_task_completed_at()
RETURNS TRIGGER AS $$
BEGIN
  -- 如果任务状态变为completed，且completed_at为空，则设置为当前时间
  IF NEW.status = 'completed' AND OLD.status != 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 创建触发器
DROP TRIGGER IF EXISTS trigger_set_task_completed_at ON tasks;
CREATE TRIGGER trigger_set_task_completed_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION set_task_completed_at();

-- 在ratings表中添加is_auto_rating字段，标记是否为系统自动评分
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS is_auto_rating BOOLEAN DEFAULT FALSE;

-- 添加注释
COMMENT ON COLUMN tasks.completed_at IS '任务完成时间，用于计算自动评价时间';
COMMENT ON COLUMN ratings.is_auto_rating IS '是否为系统自动评分（24小时未评价自动给5星）';