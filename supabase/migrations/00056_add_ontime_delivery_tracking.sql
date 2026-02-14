
-- 添加按时交付追踪字段
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS system_ontime_prediction TEXT CHECK (system_ontime_prediction IN ('system_ontime', 'system_late', NULL)),
ADD COLUMN IF NOT EXISTS final_ontime_status BOOLEAN DEFAULT NULL;

COMMENT ON COLUMN tasks.system_ontime_prediction IS '系统预判：作品提交时根据提交时间与约定截止时间自动计算';
COMMENT ON COLUMN tasks.final_ontime_status IS '最终按时状态：发布者评价时的最终裁定，用于按时率计算和信用分扣减';

-- 创建函数：计算约定截止时间
CREATE OR REPLACE FUNCTION get_task_deadline(p_task_id UUID)
RETURNS TIMESTAMP WITH TIME ZONE AS $$
DECLARE
  v_start_time TIMESTAMP WITH TIME ZONE;
  v_expected_hours INTEGER;
  v_deadline TIMESTAMP WITH TIME ZONE;
BEGIN
  -- 获取任务开始时间（从task_status_history获取）
  SELECT created_at INTO v_start_time
  FROM task_status_history
  WHERE task_id = p_task_id
    AND to_status = 'in_progress'
  ORDER BY created_at ASC
  LIMIT 1;
  
  -- 如果没有找到开始时间，使用任务创建时间
  IF v_start_time IS NULL THEN
    SELECT created_at INTO v_start_time
    FROM tasks
    WHERE id = p_task_id;
  END IF;
  
  -- 获取期望完成小时数
  SELECT expected_completion_hours INTO v_expected_hours
  FROM tasks
  WHERE id = p_task_id;
  
  -- 计算截止时间
  v_deadline := v_start_time + (v_expected_hours || ' hours')::INTERVAL;
  
  RETURN v_deadline;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_task_deadline IS '计算任务的约定截止时间（开始时间 + 期望完成小时数）';

-- 创建函数：自动计算系统预判
CREATE OR REPLACE FUNCTION calculate_system_ontime_prediction(p_task_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_deadline TIMESTAMP WITH TIME ZONE;
  v_submitted_at TIMESTAMP WITH TIME ZONE;
  v_prediction TEXT;
BEGIN
  -- 获取约定截止时间
  v_deadline := get_task_deadline(p_task_id);
  
  -- 获取作品提交时间
  SELECT work_submitted_at INTO v_submitted_at
  FROM tasks
  WHERE id = p_task_id;
  
  -- 如果没有提交时间，返回NULL
  IF v_submitted_at IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- 判断是否按时
  IF v_submitted_at <= v_deadline THEN
    v_prediction := 'system_ontime';
  ELSE
    v_prediction := 'system_late';
  END IF;
  
  -- 更新任务记录
  UPDATE tasks
  SET system_ontime_prediction = v_prediction
  WHERE id = p_task_id;
  
  RETURN v_prediction;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calculate_system_ontime_prediction IS '计算并存储系统预判：作品提交时间是否在约定截止时间内';

-- 为现有已完成的任务计算系统预判
DO $$
DECLARE
  task_record RECORD;
  prediction TEXT;
BEGIN
  FOR task_record IN 
    SELECT id 
    FROM tasks 
    WHERE status IN ('completed', 'submitted')
      AND work_submitted_at IS NOT NULL
      AND system_ontime_prediction IS NULL
  LOOP
    prediction := calculate_system_ontime_prediction(task_record.id);
    RAISE NOTICE '任务 % 的系统预判: %', task_record.id, prediction;
  END LOOP;
END $$;

-- 创建触发器：作品提交时自动计算系统预判
CREATE OR REPLACE FUNCTION trigger_calculate_ontime_prediction()
RETURNS TRIGGER AS $$
BEGIN
  -- 当work_submitted_at从NULL变为有值时，自动计算系统预判
  IF OLD.work_submitted_at IS NULL AND NEW.work_submitted_at IS NOT NULL THEN
    NEW.system_ontime_prediction := calculate_system_ontime_prediction(NEW.id);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_ontime_prediction_on_submit
BEFORE UPDATE ON tasks
FOR EACH ROW
WHEN (OLD.work_submitted_at IS NULL AND NEW.work_submitted_at IS NOT NULL)
EXECUTE FUNCTION trigger_calculate_ontime_prediction();

COMMENT ON TRIGGER calculate_ontime_prediction_on_submit ON tasks IS '作品提交时自动计算系统预判';
