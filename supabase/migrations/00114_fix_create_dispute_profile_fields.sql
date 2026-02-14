
-- 修复 create_task_dispute 函数中的字段名错误
-- username -> nickname
-- credit_score -> creator_rating / publisher_rating

DROP FUNCTION IF EXISTS create_task_dispute(UUID, UUID, TEXT, TEXT, TEXT, TEXT[]);

CREATE OR REPLACE FUNCTION create_task_dispute(
  p_task_id UUID,
  p_user_id UUID,
  p_dispute_type TEXT,
  p_dispute_stage TEXT,
  p_claim TEXT,
  p_evidence_urls TEXT[] DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_task RECORD;
  v_publisher RECORD;
  v_creator RECORD;
  v_escrow RECORD;
  v_payment_order RECORD;
  v_initiator_role TEXT;
  v_context_data JSONB;
  v_dispute_id UUID;
  v_existing_dispute RECORD;
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  -- 验证用户是否是任务参与方
  IF v_task.publisher_id != p_user_id AND v_task.selected_creator_id != p_user_id THEN
    RAISE EXCEPTION '您不是该任务的参与方，无法申请仲裁';
  END IF;

  -- 确定发起方角色
  IF v_task.publisher_id = p_user_id THEN
    v_initiator_role := 'publisher';
  ELSE
    v_initiator_role := 'creator';
  END IF;

  -- 验证任务状态是否允许申请仲裁（只有 in_progress 和 submitted 状态可以申请）
  IF v_task.status NOT IN ('in_progress', 'submitted') THEN
    RAISE EXCEPTION '当前任务状态不允许申请仲裁';
  END IF;

  -- 检查是否已有未解决的仲裁（获取详细信息）
  SELECT 
    id,
    initiator_role,
    created_at
  INTO v_existing_dispute
  FROM disputes
  WHERE task_id = p_task_id
    AND status IN ('pending', 'in_communication', 'awaiting_decision')
  LIMIT 1;

  IF FOUND THEN
    -- 根据发起方角色生成更友好的错误信息
    DECLARE
      v_initiator_text TEXT;
    BEGIN
      IF v_existing_dispute.initiator_role = 'publisher' THEN
        v_initiator_text := '发布者';
      ELSE
        v_initiator_text := '创作者';
      END IF;

      RAISE EXCEPTION '该任务已有仲裁申请正在处理中（%于 % 申请），无法重复申请', 
        v_initiator_text,
        TO_CHAR(v_existing_dispute.created_at, 'YYYY-MM-DD HH24:MI');
    END;
  END IF;

  -- 获取发布者信息（修复字段名：username -> nickname, credit_score -> publisher_rating）
  SELECT 
    id, 
    nickname, 
    avatar_url, 
    publisher_rating,
    (SELECT COUNT(*) FROM tasks WHERE publisher_id = v_task.publisher_id AND status = 'completed') AS completed_tasks
  INTO v_publisher
  FROM profiles
  WHERE id = v_task.publisher_id;

  -- 获取创作者信息（修复字段名：username -> nickname, credit_score -> creator_rating）
  SELECT 
    id, 
    nickname, 
    avatar_url, 
    creator_rating,
    (SELECT COUNT(*) FROM tasks WHERE selected_creator_id = v_task.selected_creator_id AND status = 'completed') AS completed_tasks
  INTO v_creator
  FROM profiles
  WHERE id = v_task.selected_creator_id;

  -- 获取担保信息
  SELECT * INTO v_escrow
  FROM escrow_records
  WHERE task_id = p_task_id
  ORDER BY created_at DESC
  LIMIT 1;

  -- 获取支付订单信息
  SELECT * INTO v_payment_order
  FROM payment_orders
  WHERE task_id = p_task_id AND order_type = 'deposit'
  ORDER BY created_at DESC
  LIMIT 1;

  -- 构建完整的任务上下文数据（修复字段名：username -> nickname, credit_score -> rating）
  v_context_data := jsonb_build_object(
    'task', jsonb_build_object(
      'id', v_task.id,
      'title', v_task.title,
      'description', v_task.description,
      'budget', v_task.budget,
      'task_type', v_task.task_type,
      'deadline', v_task.deadline,
      'status', v_task.status,
      'reference_videos', v_task.reference_videos,
      'reference_links', v_task.reference_links,
      'created_at', v_task.created_at,
      'matched_at', v_task.matched_at,
      'submitted_at', v_task.submitted_at,
      'completed_at', v_task.completed_at,
      'revision_count', COALESCE(v_task.revision_count, 0)
    ),
    'publisher', jsonb_build_object(
      'id', v_publisher.id,
      'nickname', v_publisher.nickname,
      'avatar_url', v_publisher.avatar_url,
      'rating', COALESCE(v_publisher.publisher_rating, 0),
      'completed_tasks', v_publisher.completed_tasks
    ),
    'creator', jsonb_build_object(
      'id', v_creator.id,
      'nickname', v_creator.nickname,
      'avatar_url', v_creator.avatar_url,
      'rating', COALESCE(v_creator.creator_rating, 0),
      'completed_tasks', v_creator.completed_tasks
    ),
    'escrow', CASE 
      WHEN v_escrow.id IS NOT NULL THEN
        jsonb_build_object(
          'amount', v_escrow.amount,
          'status', v_escrow.status,
          'frozen_at', v_escrow.frozen_at
        )
      ELSE NULL
    END,
    'payment', CASE
      WHEN v_payment_order.id IS NOT NULL THEN
        jsonb_build_object(
          'order_no', v_payment_order.order_no,
          'amount', v_payment_order.amount,
          'status', v_payment_order.status,
          'created_at', v_payment_order.created_at
        )
      ELSE NULL
    END,
    'dispute_info', jsonb_build_object(
      'initiator_role', v_initiator_role,
      'dispute_stage', p_dispute_stage,
      'dispute_type', p_dispute_type,
      'submitted_at', NOW()
    )
  );

  -- 创建仲裁工单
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
    context_data
  ) VALUES (
    p_task_id,
    v_task.publisher_id,
    v_task.selected_creator_id,
    p_dispute_type,
    v_task.budget,
    'pending',
    CASE 
      WHEN v_task.budget >= 1000 THEN 'high'
      WHEN v_task.budget >= 500 THEN 'normal'
      ELSE 'low'
    END,
    p_claim,
    p_evidence_urls,
    v_initiator_role,
    p_dispute_stage,
    v_context_data
  )
  RETURNING id INTO v_dispute_id;

  -- 发送通知给对方
  IF v_initiator_role = 'publisher' THEN
    -- 发布者发起，通知创作者
    INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
    VALUES (
      v_task.selected_creator_id,
      'dispute_created',
      '任务仲裁申请',
      CONCAT('发布者对任务《', v_task.title, '》申请了仲裁，请及时查看并回应'),
      v_dispute_id,
      'dispute',
      jsonb_build_object('task_id', p_task_id, 'dispute_id', v_dispute_id)
    );
  ELSE
    -- 创作者发起，通知发布者
    INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
    VALUES (
      v_task.publisher_id,
      'dispute_created',
      '任务仲裁申请',
      CONCAT('创作者对任务《', v_task.title, '》申请了仲裁，请及时查看并回应'),
      v_dispute_id,
      'dispute',
      jsonb_build_object('task_id', p_task_id, 'dispute_id', v_dispute_id)
    );
  END IF;

  -- 发送通知给管理员（修复：使用 platform_admins 表）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  )
  SELECT 
    id,
    'new_dispute',
    'dispute',
    v_dispute_id,
    jsonb_build_object(
      'task_id', p_task_id,
      'initiator_role', v_initiator_role,
      'dispute_type', p_dispute_type,
      'amount', v_task.budget
    )
  FROM platform_admins
  WHERE is_active = true
  LIMIT 1;

  RETURN v_dispute_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_task_dispute(UUID, UUID, TEXT, TEXT, TEXT, TEXT[]) IS '创建任务仲裁申请，自动携带完整的任务上下文数据（已修复字段名错误）';
