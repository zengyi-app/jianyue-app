CREATE OR REPLACE FUNCTION force_cancel_task(p_task_id uuid, p_admin_id uuid, p_reason text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_task_status TEXT;
  v_publisher_id UUID;
  v_refund_amount NUMERIC := 0;
BEGIN
  -- 获取任务状态和发布者ID
  SELECT status::text, publisher_id 
  INTO v_task_status, v_publisher_id
  FROM tasks
  WHERE id = p_task_id;

  IF v_task_status IS NULL THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  IF v_task_status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION '任务已完成或已取消，无法强制取消';
  END IF;

  -- 处理退款（如果有支付）
  -- 先更新并获取退款总额
  WITH updated_orders AS (
    UPDATE payment_orders
    SET 
      status = 'refunded',
      completed_at = NOW()
    WHERE task_id = p_task_id 
      AND status = 'frozen'
    RETURNING amount
  )
  SELECT COALESCE(SUM(amount), 0) INTO v_refund_amount FROM updated_orders;

  -- 更新任务状态
  UPDATE tasks
  SET 
    status = 'cancelled',
    cancellation_reason = CONCAT('管理员强制取消：', p_reason),
    extra_fields = COALESCE(extra_fields, '{}'::jsonb) || jsonb_build_object(
      'cancelled_by_admin', true,
      'cancelled_by', p_admin_id,
      'cancel_at', NOW()
    ),
    updated_at = NOW()
  WHERE id = p_task_id;

  -- 如果有退款金额，更新虚拟账户
  IF v_refund_amount > 0 THEN
    UPDATE virtual_accounts
    SET 
      frozen_amount = frozen_amount - v_refund_amount,
      balance = balance + v_refund_amount,
      updated_at = NOW()
    WHERE user_id = v_publisher_id;
  END IF;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    v_publisher_id,
    'task_cancelled',
    '任务已被管理员取消',
    CONCAT('您的任务已被管理员强制取消，原因：', p_reason),
    jsonb_build_object('task_id', p_task_id, 'reason', p_reason)
  );

  -- 如果有被选中的创作者，也要通知创作者
  INSERT INTO notifications (user_id, type, title, content, data)
  SELECT 
    selected_creator_id,
    'task_cancelled',
    '任务已被管理员取消',
    CONCAT('您接取的任务已被管理员强制取消，原因：', p_reason),
    jsonb_build_object('task_id', p_task_id, 'reason', p_reason)
  FROM tasks
  WHERE id = p_task_id AND selected_creator_id IS NOT NULL;

  -- 记录操作日志 - 修正列名为 operation_details
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'force_cancel_task',
    'task',
    p_task_id,
    jsonb_build_object('reason', p_reason, 'refund_amount', v_refund_amount)
  );

  RETURN true;
END;
$$;