-- 修复 can_apply_dispute 函数，支持 disputed 状态并返回 existing_dispute_id

CREATE OR REPLACE FUNCTION can_apply_dispute(
  p_task_id UUID,
  p_user_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_task RECORD;
  v_existing_dispute RECORD;
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '任务不存在'
    );
  END IF;

  -- 验证用户是否是任务参与方
  IF v_task.publisher_id != p_user_id AND v_task.selected_creator_id != p_user_id THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '您不是该任务的参与方'
    );
  END IF;

  -- 检查任务状态（in_progress、submitted、disputed 状态可以操作仲裁）
  IF v_task.status NOT IN ('in_progress', 'submitted', 'disputed') THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '当前任务状态不允许操作仲裁'
    );
  END IF;

  -- 检查是否已有未解决的仲裁
  SELECT id, initiated_by INTO v_existing_dispute
  FROM disputes
  WHERE task_id = p_task_id
    AND status IN ('pending', 'in_communication', 'awaiting_decision')
  LIMIT 1;

  IF FOUND THEN
    -- 已有仲裁，返回仲裁ID和提示信息
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '该任务已申请仲裁，可以撤销',
      'existing_dispute_id', v_existing_dispute.id,
      'task_status', v_task.status,
      'user_role', CASE 
        WHEN v_task.publisher_id = p_user_id THEN 'publisher'
        ELSE 'creator'
      END
    );
  END IF;

  -- 可以申请仲裁
  RETURN jsonb_build_object(
    'can_apply', true,
    'reason', '可以申请仲裁',
    'task_status', v_task.status,
    'user_role', CASE 
      WHEN v_task.publisher_id = p_user_id THEN 'publisher'
      ELSE 'creator'
    END
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;