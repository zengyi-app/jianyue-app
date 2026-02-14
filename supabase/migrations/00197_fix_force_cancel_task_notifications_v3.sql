CREATE OR REPLACE FUNCTION force_cancel_task(p_task_id uuid, p_admin_id uuid, p_reason text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_task_status TEXT;
  v_publisher_id UUID;
  v_escrow_amount NUMERIC := 0;
  v_escrow_id UUID;
BEGIN
  -- 权限检查
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = p_admin_id AND is_active = true) THEN
    RAISE EXCEPTION '无权限访问：非授权管理员';
  END IF;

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

  -- 查找并处理担保资金
  SELECT id, amount INTO v_escrow_id, v_escrow_amount
  FROM escrow_records
  WHERE task_id = p_task_id AND status = 'frozen'
  LIMIT 1;

  -- 如果有担保资金，执行退款
  IF v_escrow_id IS NOT NULL THEN
    -- 更新担保记录
    UPDATE escrow_records
    SET status = 'refunded', released_at = NOW()
    WHERE id = v_escrow_id;

    -- 更新发布者虚拟账户
    UPDATE virtual_accounts
    SET 
      frozen_amount = GREATEST(0, frozen_amount - v_escrow_amount),
      balance = balance + v_escrow_amount,
      updated_at = NOW()
    WHERE user_id = v_publisher_id;

    -- 记录退款订单
    INSERT INTO payment_orders (
      order_no, task_id, payer_id, payee_id, amount, 
      commission, actual_amount, order_type, status, completed_at, notes
    ) VALUES (
      generate_order_no(), p_task_id, v_publisher_id, v_publisher_id, v_escrow_amount, 
      0, v_escrow_amount, 'refund', 'completed', NOW(), CONCAT('管理员强制取消任务退款：', p_reason)
    );
  END IF;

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

  -- 发送通知给发布者 (修正列名 data -> metadata, 增加 related_id)
  INSERT INTO notifications (user_id, type, title, content, related_id, metadata)
  VALUES (
    v_publisher_id,
    'task_cancelled',
    '任务已被管理员取消',
    CONCAT('您的任务已被管理员强制取消，原因：', p_reason),
    p_task_id,
    jsonb_build_object('task_id', p_task_id, 'reason', p_reason)
  );

  -- 如果有被选中的创作者，也要通知创作者
  INSERT INTO notifications (user_id, type, title, content, related_id, metadata)
  SELECT 
    selected_creator_id,
    'task_cancelled',
    '任务已被管理员取消',
    CONCAT('您接取的任务已被管理员强制取消，原因：', p_reason),
    p_task_id,
    jsonb_build_object('task_id', p_task_id, 'reason', p_reason)
  FROM tasks
  WHERE id = p_task_id AND selected_creator_id IS NOT NULL;

  -- 记录操作日志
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
    jsonb_build_object('reason', p_reason, 'refund_amount', v_escrow_amount)
  );

  RETURN true;
END;
$$;