-- 创建提现管理员端RPC函数

-- 1. 获取提现申请列表
CREATE OR REPLACE FUNCTION get_withdrawal_requests(
  p_status TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  order_no TEXT,
  user_id UUID,
  user_name TEXT,
  user_phone TEXT,
  amount NUMERIC,
  withdrawal_method TEXT,
  withdrawal_account JSONB,
  status TEXT,
  rejection_reason TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    po.id,
    po.order_no,
    po.payer_id as user_id,
    p.nickname as user_name,
    p.phone as user_phone,
    po.amount,
    po.withdrawal_method,
    po.withdrawal_account,
    po.status,
    po.rejection_reason,
    po.reviewed_by,
    po.reviewed_at,
    po.created_at
  FROM payment_orders po
  LEFT JOIN profiles p ON po.payer_id = p.id
  WHERE po.order_type = 'withdrawal'
    AND (p_status IS NULL OR po.status = p_status)
  ORDER BY 
    CASE WHEN po.status = 'pending' THEN 0 ELSE 1 END,
    po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 获取提现详情
CREATE OR REPLACE FUNCTION get_withdrawal_detail(p_order_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'order', (
      SELECT jsonb_build_object(
        'id', po.id,
        'order_no', po.order_no,
        'amount', po.amount,
        'commission', po.commission,
        'actual_amount', po.actual_amount,
        'status', po.status,
        'withdrawal_method', po.withdrawal_method,
        'withdrawal_account', po.withdrawal_account,
        'rejection_reason', po.rejection_reason,
        'reviewed_by', po.reviewed_by,
        'reviewed_at', po.reviewed_at,
        'created_at', po.created_at,
        'completed_at', po.completed_at
      )
      FROM payment_orders po
      WHERE po.id = p_order_id
    ),
    'user', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'phone', p.phone,
        'avatar_url', p.avatar_url,
        'creator_rating', p.creator_rating,
        'creator_total_tasks', p.creator_total_tasks
      )
      FROM payment_orders po
      LEFT JOIN profiles p ON po.payer_id = p.id
      WHERE po.id = p_order_id
    ),
    'account', (
      SELECT jsonb_build_object(
        'balance', va.balance,
        'frozen_amount', va.frozen_amount
      )
      FROM payment_orders po
      LEFT JOIN virtual_accounts va ON po.payer_id = va.user_id
      WHERE po.id = p_order_id
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 审核通过提现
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

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    v_order.payer_id,
    'withdrawal_approved',
    '提现申请已通过',
    CONCAT('您的提现申请已审核通过，金额：¥', v_order.amount, '，预计1-3个工作日到账'),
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
    jsonb_build_object('amount', v_order.amount)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 拒绝提现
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

  -- 更新订单状态为失败
  UPDATE payment_orders
  SET 
    status = 'failed',
    rejection_reason = p_reason,
    reviewed_by = p_admin_id,
    reviewed_at = NOW(),
    completed_at = NOW()
  WHERE id = p_order_id;

  -- 退回用户余额
  UPDATE virtual_accounts
  SET balance = balance + v_order.amount
  WHERE user_id = v_order.payer_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    v_order.payer_id,
    'withdrawal_rejected',
    '提现申请被拒绝',
    CONCAT('您的提现申请被拒绝，金额：¥', v_order.amount, '，原因：', p_reason, '。资金已退回账户'),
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
    jsonb_build_object('amount', v_order.amount, 'reason', p_reason)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 获取提现统计
CREATE OR REPLACE FUNCTION get_withdrawal_stats()
RETURNS JSONB AS $$
DECLARE
  v_pending_count INTEGER;
  v_pending_amount NUMERIC;
  v_today_completed_count INTEGER;
  v_today_completed_amount NUMERIC;
  v_total_completed_count INTEGER;
  v_total_completed_amount NUMERIC;
BEGIN
  -- 待审核数量和金额
  SELECT COUNT(*), COALESCE(SUM(amount), 0)
  INTO v_pending_count, v_pending_amount
  FROM payment_orders
  WHERE order_type = 'withdrawal' AND status = 'pending';

  -- 今日完成数量和金额
  SELECT COUNT(*), COALESCE(SUM(amount), 0)
  INTO v_today_completed_count, v_today_completed_amount
  FROM payment_orders
  WHERE order_type = 'withdrawal' 
    AND status = 'completed'
    AND completed_at >= CURRENT_DATE;

  -- 总完成数量和金额
  SELECT COUNT(*), COALESCE(SUM(amount), 0)
  INTO v_total_completed_count, v_total_completed_amount
  FROM payment_orders
  WHERE order_type = 'withdrawal' AND status = 'completed';

  RETURN jsonb_build_object(
    'pending_count', v_pending_count,
    'pending_amount', v_pending_amount,
    'today_completed_count', v_today_completed_count,
    'today_completed_amount', v_today_completed_amount,
    'total_completed_count', v_total_completed_count,
    'total_completed_amount', v_total_completed_amount
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 用户取消提现
CREATE OR REPLACE FUNCTION cancel_withdrawal(
  p_order_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- 获取订单信息
  SELECT * INTO v_order
  FROM payment_orders
  WHERE id = p_order_id 
    AND order_type = 'withdrawal'
    AND payer_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '提现订单不存在或无权限';
  END IF;

  IF v_order.status != 'pending' THEN
    RAISE EXCEPTION '只能取消待审核的提现申请';
  END IF;

  -- 更新订单状态为已取消
  UPDATE payment_orders
  SET 
    status = 'cancelled',
    completed_at = NOW()
  WHERE id = p_order_id;

  -- 退回用户余额
  UPDATE virtual_accounts
  SET balance = balance + v_order.amount
  WHERE user_id = p_user_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    p_user_id,
    'withdrawal_cancelled',
    '提现申请已取消',
    CONCAT('您已取消提现申请，金额：¥', v_order.amount, '，资金已退回账户'),
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_withdrawal_requests IS '获取提现申请列表';
COMMENT ON FUNCTION get_withdrawal_detail IS '获取提现详情';
COMMENT ON FUNCTION approve_withdrawal IS '审核通过提现';
COMMENT ON FUNCTION reject_withdrawal IS '拒绝提现';
COMMENT ON FUNCTION get_withdrawal_stats IS '获取提现统计';
COMMENT ON FUNCTION cancel_withdrawal IS '用户取消提现';