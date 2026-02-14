-- 任务状态追踪系统
-- 创建任务状态变更历史表

-- 1. 创建任务状态变更历史表
CREATE TABLE IF NOT EXISTS task_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES profiles(id),
  change_type TEXT NOT NULL, -- 'status_change', 'creator_selected', 'application_rejected', 'task_cancelled'
  metadata JSONB, -- 存储额外信息，如被拒绝的申请者列表
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_task_status_history_task_id ON task_status_history(task_id);
CREATE INDEX IF NOT EXISTS idx_task_status_history_created_at ON task_status_history(created_at DESC);

-- 2. 创建选择创作者的数据库函数
CREATE OR REPLACE FUNCTION select_creator_and_reject_others(
  p_task_id UUID,
  p_creator_id UUID,
  p_publisher_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_task tasks%ROWTYPE;
  v_rejected_count INTEGER := 0;
  v_rejected_ids UUID[];
  v_application_id UUID;
BEGIN
  -- 1. 验证任务存在且属于该发布者
  SELECT * INTO v_task FROM tasks WHERE id = p_task_id AND publisher_id = p_publisher_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在或您无权操作';
  END IF;

  -- 2. 验证任务状态是否允许选择创作者
  IF v_task.status != 'published' THEN
    RAISE EXCEPTION '任务状态不允许选择创作者';
  END IF;

  -- 3. 验证创作者是否已申请该任务
  SELECT id INTO v_application_id 
  FROM task_applications 
  WHERE task_id = p_task_id AND creator_id = p_creator_id AND status = 'pending';
  
  IF NOT FOUND THEN
    RAISE EXCEPTION '该创作者未申请此任务';
  END IF;

  -- 4. 更新任务状态和选中的创作者
  UPDATE tasks 
  SET 
    status = 'in_progress',
    selected_creator_id = p_creator_id,
    updated_at = NOW()
  WHERE id = p_task_id;

  -- 5. 更新被选中创作者的申请状态
  UPDATE task_applications
  SET status = 'accepted'
  WHERE id = v_application_id;

  -- 6. 获取其他待处理的申请者ID
  SELECT ARRAY_AGG(creator_id) INTO v_rejected_ids
  FROM task_applications
  WHERE task_id = p_task_id 
    AND creator_id != p_creator_id 
    AND status = 'pending';

  -- 7. 批量拒绝其他申请者
  IF v_rejected_ids IS NOT NULL THEN
    -- 更新申请状态为已拒绝
    UPDATE task_applications
    SET status = 'rejected'
    WHERE task_id = p_task_id 
      AND creator_id = ANY(v_rejected_ids)
      AND status = 'pending';
    
    GET DIAGNOSTICS v_rejected_count = ROW_COUNT;

    -- 释放被拒绝申请者的额度
    UPDATE profiles
    SET current_tasks_count = GREATEST(0, current_tasks_count - 1)
    WHERE id = ANY(v_rejected_ids);
  END IF;

  -- 8. 记录状态变更历史
  INSERT INTO task_status_history (
    task_id,
    from_status,
    to_status,
    changed_by,
    change_type,
    metadata
  ) VALUES (
    p_task_id,
    'published',
    'in_progress',
    p_publisher_id,
    'creator_selected',
    jsonb_build_object(
      'selected_creator_id', p_creator_id,
      'rejected_creator_ids', v_rejected_ids,
      'rejected_count', v_rejected_count
    )
  );

  -- 9. 返回结果
  RETURN jsonb_build_object(
    'success', true,
    'selected_creator_id', p_creator_id,
    'rejected_count', v_rejected_count,
    'rejected_creator_ids', v_rejected_ids
  );
END;
$$;

-- 3. 创建记录状态变更的函数
CREATE OR REPLACE FUNCTION record_task_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- 只在状态发生变化时记录
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO task_status_history (
      task_id,
      from_status,
      to_status,
      change_type,
      metadata
    ) VALUES (
      NEW.id,
      OLD.status,
      NEW.status,
      'status_change',
      jsonb_build_object(
        'selected_creator_id', NEW.selected_creator_id,
        'publisher_confirmed', NEW.publisher_confirmed,
        'creator_confirmed', NEW.creator_confirmed
      )
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- 4. 创建触发器（仅在触发器不存在时创建）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_record_task_status_change'
  ) THEN
    CREATE TRIGGER trigger_record_task_status_change
    AFTER UPDATE ON tasks
    FOR EACH ROW
    EXECUTE FUNCTION record_task_status_change();
  END IF;
END;
$$;

-- 5. RLS 策略
ALTER TABLE task_status_history ENABLE ROW LEVEL SECURITY;

-- 允许所有认证用户查看状态历史
CREATE POLICY "任务状态历史可查看" ON task_status_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_status_history.task_id
        AND (
          tasks.publisher_id = auth.uid()
          OR tasks.selected_creator_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM task_applications
            WHERE task_applications.task_id = tasks.id
              AND task_applications.creator_id = auth.uid()
          )
        )
    )
  );

-- 系统自动插入（通过函数和触发器）
CREATE POLICY "系统可插入状态历史" ON task_status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 6. 为现有任务创建初始状态记录
INSERT INTO task_status_history (task_id, to_status, change_type, metadata, created_at)
SELECT 
  id,
  status,
  'status_change',
  jsonb_build_object('initial_record', true),
  created_at
FROM tasks
WHERE NOT EXISTS (
  SELECT 1 FROM task_status_history WHERE task_status_history.task_id = tasks.id
);

-- 7. 添加注释
COMMENT ON TABLE task_status_history IS '任务状态变更历史记录表';
COMMENT ON COLUMN task_status_history.change_type IS '变更类型：status_change=状态变更, creator_selected=选择创作者, application_rejected=拒绝申请, task_cancelled=任务取消';
COMMENT ON FUNCTION select_creator_and_reject_others IS '选择创作者并自动拒绝其他申请者，释放额度';
