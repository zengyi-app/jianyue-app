-- 修复 admin_get_user_financial_stats 函数的查询条件
-- 使用正确的 order_type 和字段

DROP FUNCTION IF EXISTS admin_get_user_financial_stats(UUID, UUID);

CREATE OR REPLACE FUNCTION admin_get_user_financial_stats(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  -- 如果没有传递管理员 ID，尝试从 uid() 获取
  IF p_admin_id IS NULL THEN
    p_admin_id := uid();
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 计算用户的财务统计
  SELECT jsonb_build_object(
    -- 累计充值金额（修复：使用 payer_id 而不是 payee_id）
    'total_recharge', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payer_id = p_user_id
        AND order_type = 'recharge'
        AND status = 'completed'
    ), 0),
    
    -- 实际消费金额（修复：使用 deposit 而不是 task_payment）
    'total_spent', COALESCE((
      SELECT SUM(po.amount)
      FROM payment_orders po
      LEFT JOIN payment_orders refund ON refund.task_id = po.task_id 
        AND refund.order_type = 'refund' 
        AND refund.status = 'completed'
      WHERE po.payer_id = p_user_id
        AND po.order_type = 'deposit'
        AND po.status = 'completed'
        AND refund.id IS NULL  -- 排除已退款的任务
    ), 0),
    
    -- 累计退款金额（修复：使用 payee_id，因为退款是用户收到的钱）
    'total_refund', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payee_id = p_user_id
        AND order_type = 'refund'
        AND status = 'completed'
    ), 0),
    
    -- 累计收入金额（任务收款，使用 payee_id）
    'total_income', COALESCE((
      SELECT SUM(actual_amount)
      FROM payment_orders
      WHERE payee_id = p_user_id
        AND order_type = 'task_settlement'
        AND status = 'completed'
    ), 0),
    
    -- 累计提现金额
    'total_withdrawal', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payer_id = p_user_id
        AND order_type = 'withdrawal'
        AND status = 'completed'
    ), 0)
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_get_user_financial_stats IS '管理员获取用户财务统计（修复查询条件）';