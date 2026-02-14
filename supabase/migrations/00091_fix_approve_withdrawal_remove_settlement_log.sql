
-- 修复 approve_withdrawal 函数
-- 移除 settlement_logs 插入（提现不需要记录到结算日志）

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

  -- 注意：提现不需要记录到 settlement_logs
  -- settlement_logs 是用于任务结算的，提现已经在 payment_orders 中记录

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
