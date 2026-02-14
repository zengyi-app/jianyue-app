
-- 优化仲裁申请的错误提示信息
-- 确保用户清楚了解为什么无法申请仲裁

DROP FUNCTION IF EXISTS can_apply_dispute(UUID, UUID);

CREATE OR REPLACE FUNCTION can_apply_dispute(
  p_task_id UUID,
  p_user_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_task RECORD;
  v_has_pending_dispute BOOLEAN;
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

  -- 检查任务状态（只有 in_progress 和 submitted 状态可以申请仲裁）
  IF v_task.status NOT IN ('in_progress', 'submitted') THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '当前任务状态不允许申请仲裁'
    );
  END IF;

  -- 检查是否已有未解决的仲裁（获取详细信息）
  SELECT 
    id,
    initiator_role,
    dispute_type,
    status,
    created_at
  INTO v_existing_dispute
  FROM disputes
  WHERE task_id = p_task_id
    AND status IN ('pending', 'in_communication', 'awaiting_decision')
  LIMIT 1;

  IF FOUND THEN
    -- 根据发起方角色生成更友好的提示信息
    DECLARE
      v_initiator_text TEXT;
      v_reason_text TEXT;
    BEGIN
      -- 确定发起方文本
      IF v_existing_dispute.initiator_role = 'publisher' THEN
        v_initiator_text := '发布者';
      ELSE
        v_initiator_text := '创作者';
      END IF;

      -- 生成提示信息
      v_reason_text := CONCAT(
        '该任务已有仲裁申请正在处理中（',
        v_initiator_text,
        '于 ',
        TO_CHAR(v_existing_dispute.created_at, 'YYYY-MM-DD HH24:MI'),
        ' 申请），请等待平台处理'
      );

      RETURN jsonb_build_object(
        'can_apply', false,
        'reason', v_reason_text,
        'existing_dispute_id', v_existing_dispute.id,
        'existing_dispute_status', v_existing_dispute.status
      );
    END;
  END IF;

  -- 可以申请仲裁
  RETURN jsonb_build_object(
    'can_apply', true,
    'reason', '',
    'task_status', v_task.status,
    'user_role', CASE 
      WHEN v_task.publisher_id = p_user_id THEN 'publisher'
      ELSE 'creator'
    END
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION can_apply_dispute(UUID, UUID) IS '检查任务是否可以申请仲裁，提供详细的错误提示信息';
