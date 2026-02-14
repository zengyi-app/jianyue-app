CREATE OR REPLACE FUNCTION public.create_task_dispute(
  p_task_id uuid,
  p_user_id uuid,
  p_dispute_type text,
  p_dispute_stage text,
  p_claim text,
  p_evidence_urls text[] DEFAULT NULL
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_task RECORD;
  v_dispute_id uuid;
  v_user_role text;
  v_can_apply_check jsonb;
BEGIN
  -- 1. 检查是否可以申请
  v_can_apply_check := can_apply_dispute(p_task_id, p_user_id);
  IF NOT (v_can_apply_check->>'can_apply')::boolean THEN
    RAISE EXCEPTION '%', v_can_apply_check->>'reason';
  END IF;

  -- 2. 获取任务信息和用户角色
  SELECT * INTO v_task FROM tasks WHERE id = p_task_id;
  v_user_role := v_can_apply_check->>'user_role';

  -- 3. 插入纠纷记录
  INSERT INTO disputes (
    task_id,
    publisher_id,
    creator_id,
    dispute_type,
    amount,
    status,
    priority,
    publisher_claim,
    evidence_urls,
    initiator_role,
    dispute_stage,
    created_at,
    updated_at
  ) VALUES (
    p_task_id,
    v_task.publisher_id,
    v_task.selected_creator_id,
    p_dispute_type,
    v_task.budget,
    'pending',
    'normal',
    p_claim,
    p_evidence_urls,
    v_user_role,
    p_dispute_stage,
    NOW(),
    NOW()
  ) RETURNING id INTO v_dispute_id;

  -- 4. 更新任务状态为 disputed
  UPDATE tasks 
  SET 
    status = 'disputed',
    updated_at = NOW()
  WHERE id = p_task_id;

  -- 5. 发送通知给对方
  DECLARE
    v_target_user_id uuid;
    v_initiator_name text;
  BEGIN
    IF v_user_role = 'publisher' THEN
      v_target_user_id := v_task.selected_creator_id;
      v_initiator_name := '发布者';
    ELSE
      v_target_user_id := v_task.publisher_id;
      v_initiator_name := '创作者';
    END IF;

    -- 确保对方存在
    IF v_target_user_id IS NOT NULL THEN
      INSERT INTO notifications (user_id, type, title, content, related_id)
      VALUES (
        v_target_user_id,
        'task_dispute',
        '任务仲裁申请通知',
        format('您参与的任务 "%s" 已由%s发起仲裁申请。', v_task.title, v_initiator_name),
        p_task_id
      );
    END IF;
  END;

  RETURN v_dispute_id;
END;
$function$;