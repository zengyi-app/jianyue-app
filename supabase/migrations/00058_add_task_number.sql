
-- 为任务添加任务编号功能

-- 1. 添加任务编号字段
ALTER TABLE tasks
ADD COLUMN task_number TEXT UNIQUE;

COMMENT ON COLUMN tasks.task_number IS '任务编号，格式：JY+年月日+4位序号，例如：JY2026020300001';

-- 2. 创建序列表用于生成每日递增序号
CREATE TABLE IF NOT EXISTS task_number_sequence (
  date_key DATE PRIMARY KEY DEFAULT CURRENT_DATE,
  sequence_number INTEGER DEFAULT 0
);

COMMENT ON TABLE task_number_sequence IS '任务编号序列表，用于生成每日递增的任务编号';

-- 3. 创建生成任务编号的函数
CREATE OR REPLACE FUNCTION generate_task_number()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_date_key DATE;
  v_sequence INTEGER;
  v_task_number TEXT;
BEGIN
  -- 获取当前日期（东八区）
  v_date_key := (NOW() AT TIME ZONE 'Asia/Shanghai')::DATE;
  
  -- 获取并更新序号（使用行锁避免并发问题）
  INSERT INTO task_number_sequence (date_key, sequence_number)
  VALUES (v_date_key, 1)
  ON CONFLICT (date_key)
  DO UPDATE SET sequence_number = task_number_sequence.sequence_number + 1
  RETURNING sequence_number INTO v_sequence;
  
  -- 生成任务编号：JY + 年月日 + 5位序号
  -- 例如：JY2026020300001
  v_task_number := 'JY' || 
                   TO_CHAR(v_date_key, 'YYYYMMDD') || 
                   LPAD(v_sequence::TEXT, 5, '0');
  
  RETURN v_task_number;
END;
$$;

COMMENT ON FUNCTION generate_task_number IS '生成任务编号，格式：JY+年月日+5位序号';

-- 4. 创建触发器函数：在插入任务时自动生成任务编号
CREATE OR REPLACE FUNCTION set_task_number()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 如果任务编号为空，则自动生成
  IF NEW.task_number IS NULL THEN
    NEW.task_number := generate_task_number();
  END IF;
  
  RETURN NEW;
END;
$$;

-- 5. 创建触发器
DROP TRIGGER IF EXISTS trigger_set_task_number ON tasks;
CREATE TRIGGER trigger_set_task_number
  BEFORE INSERT ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION set_task_number();

COMMENT ON TRIGGER trigger_set_task_number ON tasks IS '在插入任务时自动生成任务编号';

-- 6. 为现有任务生成任务编号
DO $$
DECLARE
  v_task RECORD;
  v_task_number TEXT;
BEGIN
  -- 按创建时间顺序为现有任务生成编号
  FOR v_task IN 
    SELECT id, created_at
    FROM tasks
    WHERE task_number IS NULL
    ORDER BY created_at
  LOOP
    -- 生成任务编号
    v_task_number := generate_task_number();
    
    -- 更新任务编号
    UPDATE tasks
    SET task_number = v_task_number
    WHERE id = v_task.id;
  END LOOP;
  
  RAISE NOTICE '已为 % 个现有任务生成任务编号', (SELECT COUNT(*) FROM tasks WHERE task_number IS NOT NULL);
END $$;

-- 7. 创建索引提升查询性能
CREATE INDEX IF NOT EXISTS idx_tasks_task_number ON tasks(task_number);

COMMENT ON INDEX idx_tasks_task_number IS '任务编号索引，用于快速查询';
