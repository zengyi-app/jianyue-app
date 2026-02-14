
-- 修复管理员提现RPC函数中的通知字段名称
-- 将 data 改为 metadata

-- 先删除旧函数
DROP FUNCTION IF EXISTS approve_withdrawal(UUID, UUID);
DROP FUNCTION IF EXISTS reject_withdrawal(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS force_cancel_withdrawal(UUID, UUID, TEXT);

-- 3. 审核通过提现（修复版）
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

  -- 记录结算日志
  INSERT INTO settlement_logs (
    order_id,
    payer_id,
    payee_id,
    amount,
    commission,
    actual_amount,
    settlement_type,
    status
  ) VALUES (
    p_order_id,
    v_order.payer_id,
    NULL, -- 提现没有收款方
    v_order.amount,
    v_order.commission,
    v_order.actual_amount,
    'withdrawal',
    'completed'
  );

  -- 发送通知（修复：使用 metadata 而不是 data）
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

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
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

-- 4. 审核拒绝提现（修复版）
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

  -- 发送通知（修复：使用 metadata 而不是 data）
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

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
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

-- 6. 强制取消提现（管理员操作）（修复版）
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

  -- 发送通知（修复：使用 metadata 而不是 data）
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

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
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
