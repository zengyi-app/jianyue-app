CREATE OR REPLACE FUNCTION public.resolve_dispute(p_dispute_id uuid, p_admin_id uuid, p_decision text, p_decision_reason text, p_refund_amount numeric DEFAULT NULL::numeric, p_payout_amount numeric DEFAULT NULL::numeric, p_credit_adjustment jsonb DEFAULT NULL::jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_dispute RECORD;
  v_task RECORD;
  v_decision_text TEXT;
BEGIN
  -- 获取纠纷信息
  SELECT * INTO v_dispute FROM disputes WHERE id = p_dispute_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '纠纷不存在';
  END IF;

  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = v_dispute.task_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  -- 生成裁决结论文本
  CASE p_decision
    WHEN 'support_publisher' THEN
      v_decision_text := format('经平台裁定，支持发布者。任务款项 ¥%.2f 已全额退回至发布者余额。', COALESCE(p_refund_amount, 0));
    WHEN 'support_creator' THEN
      v_decision_text := format('经平台裁定，支持创作者。任务款项 ¥%.2f 已全额支付至创作者余额。', COALESCE(p_payout_amount, 0));
    WHEN 'compromise' THEN
      v_decision_text := format('经平台裁定，采用折中方案。发布者退款 ¥%.2f，创作者获得 ¥%.2f。', COALESCE(p_refund_amount, 0), COALESCE(p_payout_amount, 0));
    ELSE
      v_decision_text := '经平台裁定，纠纷已处理完成。';
  END CASE;

  -- 更新纠纷状态
  UPDATE disputes
  SET 
    status = 'resolved',
    decision = p_decision,
    decision_reason = p_decision_reason,
    refund_amount = COALESCE(p_refund_amount, 0),
    payout_amount = COALESCE(p_payout_amount, 0),
    credit_adjustment = p_credit_adjustment,
    resolved_at = NOW(),
    resolved_by = p_admin_id
  WHERE id = p_dispute_id;

  -- 更新任务状态为 arbitration_completed
  UPDATE tasks
  SET 
    status = 'arbitration_completed',
    arbitration_decision = v_decision_text,
    arbitration_completed_at = NOW(),
    arbitration_fund_distribution = jsonb_build_object(
      'publisher_amount', COALESCE(p_refund_amount, 0),
      'creator_amount', COALESCE(p_payout_amount, 0),
      'platform_fee', v_task.budget - COALESCE(p_refund_amount, 0) - COALESCE(p_payout_amount, 0),
      'decision', p_decision,
      'decision_reason', p_decision_reason
    ),
    updated_at = NOW()
  WHERE id = v_dispute.task_id;

  -- 调整信用分 (更新 credit_scores 表)
  IF p_credit_adjustment IS NOT NULL THEN
    -- 调整发布者信用分
    IF (p_credit_adjustment->>'publisher_adjustment')::INTEGER != 0 THEN
      INSERT INTO credit_scores (user_id, publisher_adjustment)
      VALUES (v_dispute.publisher_id, (p_credit_adjustment->>'publisher_adjustment')::INTEGER)
      ON CONFLICT (user_id) 
      DO UPDATE SET 
        publisher_adjustment = credit_scores.publisher_adjustment + EXCLUDED.publisher_adjustment,
        updated_at = NOW();
    END IF;
    
    -- 调整创作者信用分
    IF (p_credit_adjustment->>'creator_adjustment')::INTEGER != 0 THEN
      INSERT INTO credit_scores (user_id, creator_adjustment)
      VALUES (v_dispute.creator_id, (p_credit_adjustment->>'creator_adjustment')::INTEGER)
      ON CONFLICT (user_id) 
      DO UPDATE SET 
        creator_adjustment = credit_scores.creator_adjustment + EXCLUDED.creator_adjustment,
        updated_at = NOW();
    END IF;
  END IF;

  -- 通知双方
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES 
    (v_dispute.publisher_id, 'task_update', '纠纷已裁决', format('您的纠纷已处理完成。%s', v_decision_text), v_dispute.task_id),
    (v_dispute.creator_id, 'task_update', '纠纷已裁决', format('纠纷已处理完成。%s', v_decision_text), v_dispute.task_id);

  -- 记录操作日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (
    p_admin_id,
    'resolve_dispute',
    'dispute',
    p_dispute_id,
    jsonb_build_object(
      'decision', p_decision,
      'decision_text', v_decision_text,
      'refund_amount', p_refund_amount,
      'payout_amount', p_payout_amount,
      'task_id', v_dispute.task_id,
      'task_status_updated', 'arbitration_completed'
    )
  );

  RETURN true;
END;
$function$;