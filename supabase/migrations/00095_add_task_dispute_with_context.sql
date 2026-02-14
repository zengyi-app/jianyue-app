
-- 为任务流程的各个争议节点增加仲裁申请功能
-- 自动携带完整的任务上下文数据

-- 1. 添加 context_data 字段到 disputes 表（如果不存在）
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS context_data JSONB;
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS initiator_role TEXT CHECK (initiator_role IN ('publisher', 'creator'));
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS dispute_stage TEXT CHECK (dispute_stage IN ('in_progress', 'pending_review', 'pending_confirm_received', 'pending_confirm_completed'));

-- 添加字段注释
COMMENT ON COLUMN disputes.context_data IS '任务上下文数据：包含任务详情、参与方信息、进度信息、作品信息、支付信息等';
COMMENT ON COLUMN disputes.initiator_role IS '争议发起方角色：publisher（发布者）或 creator（创作者）';
COMMENT ON COLUMN disputes.dispute_stage IS '争议发生阶段：in_progress（进行中）、pending_review（待验收）、pending_confirm_received（待确认收到）、pending_confirm_completed（待确认完成）';

-- 2. 创建任务仲裁申请函数（自动携带完整上下文）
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
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  -- 验证用户是否是任务参与方
  IF v_task.publisher_id != p_user_id AND v_task.creator_id != p_user_id THEN
    RAISE EXCEPTION '您不是该任务的参与方，无法申请仲裁';
  END IF;

  -- 确定发起方角色
  IF v_task.publisher_id = p_user_id THEN
    v_initiator_role := 'publisher';
  ELSE
    v_initiator_role := 'creator';
  END IF;

  -- 验证任务状态是否允许申请仲裁
  IF v_task.status NOT IN ('in_progress', 'pending_review', 'pending_confirm_received', 'pending_confirm_completed') THEN
    RAISE EXCEPTION '当前任务状态不允许申请仲裁';
  END IF;

  -- 检查是否已有未解决的仲裁
  IF EXISTS (
    SELECT 1 FROM disputes
    WHERE task_id = p_task_id
      AND status IN ('pending', 'in_communication', 'awaiting_decision')
  ) THEN
    RAISE EXCEPTION '该任务已有未解决的仲裁申请';
  END IF;

  -- 获取发布者信息
  SELECT 
    id, username, avatar_url, credit_score,
    (SELECT COUNT(*) FROM tasks WHERE publisher_id = v_task.publisher_id AND status = 'completed') AS completed_tasks
  INTO v_publisher
  FROM profiles
  WHERE id = v_task.publisher_id;

  -- 获取创作者信息
  SELECT 
    id, username, avatar_url, credit_score,
    (SELECT COUNT(*) FROM tasks WHERE creator_id = v_task.creator_id AND status = 'completed') AS completed_tasks
  INTO v_creator
  FROM profiles
  WHERE id = v_task.creator_id;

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

  -- 构建完整的任务上下文数据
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
      'username', v_publisher.username,
      'avatar_url', v_publisher.avatar_url,
      'credit_score', v_publisher.credit_score,
      'completed_tasks', v_publisher.completed_tasks
    ),
    'creator', jsonb_build_object(
      'id', v_creator.id,
      'username', v_creator.username,
      'avatar_url', v_creator.avatar_url,
      'credit_score', v_creator.credit_score,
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
    v_task.creator_id,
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
      v_task.creator_id,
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

  -- 发送通知给管理员（可选：通过触发器或定时任务实现）
  -- 这里简化处理，直接插入通知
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
  FROM admin_users
  WHERE is_active = true
  LIMIT 1;

  RETURN v_dispute_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 创建获取任务仲裁历史的函数
CREATE OR REPLACE FUNCTION get_task_disputes(
  p_task_id UUID
)
RETURNS TABLE (
  id UUID,
  dispute_type TEXT,
  status TEXT,
  priority TEXT,
  initiator_role TEXT,
  dispute_stage TEXT,
  publisher_claim TEXT,
  creator_response TEXT,
  evidence_urls TEXT[],
  decision TEXT,
  decision_reason TEXT,
  created_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    d.id,
    d.dispute_type,
    d.status,
    d.priority,
    d.initiator_role,
    d.dispute_stage,
    d.publisher_claim,
    d.creator_response,
    d.evidence_urls,
    d.decision,
    d.decision_reason,
    d.created_at,
    d.resolved_at
  FROM disputes d
  WHERE d.task_id = p_task_id
  ORDER BY d.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 创建检查任务是否可以申请仲裁的函数
CREATE OR REPLACE FUNCTION can_apply_dispute(
  p_task_id UUID,
  p_user_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_task RECORD;
  v_has_pending_dispute BOOLEAN;
  v_can_apply BOOLEAN := false;
  v_reason TEXT := '';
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
  IF v_task.publisher_id != p_user_id AND v_task.creator_id != p_user_id THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '您不是该任务的参与方'
    );
  END IF;

  -- 检查任务状态
  IF v_task.status NOT IN ('in_progress', 'pending_review', 'pending_confirm_received', 'pending_confirm_completed') THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '当前任务状态不允许申请仲裁'
    );
  END IF;

  -- 检查是否已有未解决的仲裁
  SELECT EXISTS (
    SELECT 1 FROM disputes
    WHERE task_id = p_task_id
      AND status IN ('pending', 'in_communication', 'awaiting_decision')
  ) INTO v_has_pending_dispute;

  IF v_has_pending_dispute THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '该任务已有未解决的仲裁申请'
    );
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

-- 添加函数注释
COMMENT ON FUNCTION create_task_dispute(UUID, UUID, TEXT, TEXT, TEXT, TEXT[]) IS '创建任务仲裁申请，自动携带完整的任务上下文数据';
COMMENT ON FUNCTION get_task_disputes(UUID) IS '获取任务的仲裁历史记录';
COMMENT ON FUNCTION can_apply_dispute(UUID, UUID) IS '检查任务是否可以申请仲裁';
