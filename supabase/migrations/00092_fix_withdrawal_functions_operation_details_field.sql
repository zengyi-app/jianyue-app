
-- 修复提现RPC函数中的 admin_operation_logs 字段名
-- details → operation_details

-- 重新创建 approve_withdrawal
DROP FUNCTION IF EXISTS approve_withdrawal(UUID, UUID);

CREATE OR REPLACE FUNCTION approve_withdrawal(
  p_order_id UUID,
  p_admin_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- 获取订单信息
  SELECT * INTO v_order
  FROM payment_orders
  WHERE id = p_order_id AND order_type = 'withdrawal';

  IF NOT FOUND THEN
    RAISE EXCEPTION '提现订单不存在';
  END IF;

  IF v_order.status != 'pending' THEN
    RAISE EXCEPTION '订单状态不正确，当前状态：%', v_order.status;
  END IF;

  -- 更新订单状态为处理中
  UPDATE payment_orders
  SET 
    status = 'processing',
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_order_id;

  -- 模拟支付处理（实际应该调用第三方支付接口）
  -- 这里直接标记为完成
  UPDATE payment_orders
  SET 
    status = 'completed',
    completed_at = NOW()
  WHERE id = p_order_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_approved',
    '提现申请已通过',
    CONCAT('您的提现申请已审核通过，金额：¥', v_order.amount, '，预计1-3个工作日到账'),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount)
  );

  -- 记录操作日志（修复：使用 operation_details 而不是 details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'approve_withdrawal',
    'payment_order',
    p_order_id,
    jsonb_build_object('amount', v_order.amount, 'user_id', v_order.payer_id)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 重新创建 reject_withdrawal
DROP FUNCTION IF EXISTS reject_withdrawal(UUID, UUID, TEXT);

CREATE OR REPLACE FUNCTION reject_withdrawal(
  p_order_id UUID,
  p_admin_id UUID,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- 获取订单信息
  SELECT * INTO v_order
  FROM payment_orders
  WHERE id = p_order_id AND order_type = 'withdrawal';

  IF NOT FOUND THEN
    RAISE EXCEPTION '提现订单不存在';
  END IF;

  IF v_order.status != 'pending' THEN
    RAISE EXCEPTION '订单状态不正确，当前状态：%', v_order.status;
  END IF;

  -- 更新订单状态
  UPDATE payment_orders
  SET 
    status = 'failed',
    rejection_reason = p_reason,
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_order_id;

  -- 退回余额
  UPDATE virtual_accounts
  SET balance = balance + v_order.amount
  WHERE user_id = v_order.payer_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_rejected',
    '提现申请被拒绝',
    CONCAT('您的提现申请被拒绝，金额：¥', v_order.amount, '，原因：', p_reason, '。金额已退回账户'),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount, 'reason', p_reason)
  );

  -- 记录操作日志（修复：使用 operation_details 而不是 details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'reject_withdrawal',
    'payment_order',
    p_order_id,
    jsonb_build_object('amount', v_order.amount, 'user_id', v_order.payer_id, 'reason', p_reason)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 重新创建 force_cancel_withdrawal
DROP FUNCTION IF EXISTS force_cancel_withdrawal(UUID, UUID, TEXT);

CREATE OR REPLACE FUNCTION force_cancel_withdrawal(
  p_order_id UUID,
  p_admin_id UUID,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- 获取订单信息
  SELECT * INTO v_order
  FROM payment_orders
  WHERE id = p_order_id AND order_type = 'withdrawal';

  IF NOT FOUND THEN
    RAISE EXCEPTION '提现订单不存在';
  END IF;

  IF v_order.status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION '订单状态不允许取消，当前状态：%', v_order.status;
  END IF;

  -- 更新订单状态
  UPDATE payment_orders
  SET 
    status = 'cancelled',
    rejection_reason = p_reason,
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_order_id;

  -- 如果是pending状态，需要退回余额
  IF v_order.status = 'pending' THEN
    UPDATE virtual_accounts
    SET balance = balance + v_order.amount
    WHERE user_id = v_order.payer_id;
  END IF;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_force_cancelled',
    '提现已被取消',
    CONCAT('您的提现申请已被管理员取消，金额：¥', v_order.amount, '，原因：', p_reason),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount, 'reason', p_reason)
  );

  -- 记录操作日志（修复：使用 operation_details 而不是 details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'force_cancel_withdrawal',
    'payment_order',
    p_order_id,
    jsonb_build_object('amount', v_order.amount, 'user_id', v_order.payer_id, 'reason', p_reason)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
