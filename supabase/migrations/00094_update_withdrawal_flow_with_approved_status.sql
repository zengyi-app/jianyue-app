
-- 修改提现流程，添加 approved（审核通过）状态
-- 新流程：pending → approved → processing → completed/failed

-- 1. 更新 payment_orders 表的 status 检查约束
ALTER TABLE payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;
ALTER TABLE payment_orders ADD CONSTRAINT payment_orders_status_check 
  CHECK (status IN ('pending', 'approved', 'processing', 'completed', 'cancelled', 'refunded', 'failed'));

-- 2. 重新创建 approve_withdrawal 函数（审核通过后状态改为 approved）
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

  -- 更新订单状态为 approved（审核通过，等待打款）
  UPDATE payment_orders
  SET 
    status = 'approved',
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_order_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_approved',
    '提现申请已通过',
    CONCAT('您的提现申请已审核通过，金额：¥', v_order.amount, '，正在处理打款，预计1-3个工作日到账'),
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

-- 3. 创建 process_withdrawal_payout 函数（开始打款）
CREATE OR REPLACE FUNCTION process_withdrawal_payout(
  p_order_id UUID,
  p_third_party_order_no TEXT DEFAULT NULL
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

  IF v_order.status != 'approved' THEN
    RAISE EXCEPTION '订单状态不正确，当前状态：%。只有审核通过的订单才能开始打款', v_order.status;
  END IF;

  -- 更新订单状态为 processing（打款中）
  UPDATE payment_orders
  SET 
    status = 'processing',
    third_party_order_no = p_third_party_order_no,
    updated_at = NOW()
  WHERE id = p_order_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_processing',
    '提现正在处理',
    CONCAT('您的提现申请正在打款中，金额：¥', v_order.amount, '，预计1-3个工作日到账'),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 创建 complete_withdrawal_payout 函数（打款成功）
CREATE OR REPLACE FUNCTION complete_withdrawal_payout(
  p_order_id UUID,
  p_callback_data JSONB DEFAULT NULL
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

  IF v_order.status != 'processing' THEN
    RAISE EXCEPTION '订单状态不正确，当前状态：%。只有打款中的订单才能标记为完成', v_order.status;
  END IF;

  -- 更新订单状态为 completed（已到账）
  UPDATE payment_orders
  SET 
    status = 'completed',
    completed_at = NOW(),
    callback_data = p_callback_data,
    updated_at = NOW()
  WHERE id = p_order_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_completed',
    '提现已到账',
    CONCAT('您的提现已成功到账，金额：¥', v_order.amount),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 创建 fail_withdrawal_payout 函数（打款失败）
CREATE OR REPLACE FUNCTION fail_withdrawal_payout(
  p_order_id UUID,
  p_failure_reason TEXT,
  p_callback_data JSONB DEFAULT NULL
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

  IF v_order.status NOT IN ('processing', 'approved') THEN
    RAISE EXCEPTION '订单状态不正确，当前状态：%', v_order.status;
  END IF;

  -- 更新订单状态为 failed（打款失败）
  UPDATE payment_orders
  SET 
    status = 'failed',
    rejection_reason = p_failure_reason,
    callback_data = p_callback_data,
    updated_at = NOW()
  WHERE id = p_order_id;

  -- 退回余额
  UPDATE virtual_accounts
  SET balance = balance + v_order.amount
  WHERE user_id = v_order.payer_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    v_order.payer_id,
    'withdrawal_failed',
    '提现失败',
    CONCAT('您的提现失败，金额：¥', v_order.amount, '，原因：', p_failure_reason, '。金额已退回账户'),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount, 'reason', p_failure_reason)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 创建查询异常订单的函数（补偿机制）
CREATE OR REPLACE FUNCTION get_stuck_withdrawal_orders(
  p_timeout_minutes INTEGER DEFAULT 30
)
RETURNS TABLE (
  id UUID,
  order_no TEXT,
  user_id UUID,
  amount NUMERIC,
  status TEXT,
  third_party_order_no TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  stuck_duration_minutes INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    po.id,
    po.order_no,
    po.payer_id AS user_id,
    po.amount,
    po.status::TEXT,
    po.third_party_order_no,
    po.created_at,
    po.updated_at,
    EXTRACT(EPOCH FROM (NOW() - po.updated_at))::INTEGER / 60 AS stuck_duration_minutes
  FROM payment_orders po
  WHERE po.order_type = 'withdrawal'
    AND po.status = 'processing'
    AND po.updated_at < NOW() - (p_timeout_minutes || ' minutes')::INTERVAL
  ORDER BY po.updated_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加函数注释
COMMENT ON FUNCTION process_withdrawal_payout(UUID, TEXT) IS '开始处理提现打款（状态：approved → processing）';
COMMENT ON FUNCTION complete_withdrawal_payout(UUID, JSONB) IS '完成提现打款（状态：processing → completed）';
COMMENT ON FUNCTION fail_withdrawal_payout(UUID, TEXT, JSONB) IS '提现打款失败（状态：processing/approved → failed）';
COMMENT ON FUNCTION get_stuck_withdrawal_orders(INTEGER) IS '查询长时间处于打款中状态的异常订单';
