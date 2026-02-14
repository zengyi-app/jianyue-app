-- 修复"实际消费"统计逻辑，排除已退款的订单
CREATE OR REPLACE FUNCTION public.admin_get_user_financial_stats(
  p_user_id uuid,
  p_admin_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_result JSONB;
  v_total_recharge NUMERIC;
  v_total_spent NUMERIC;
  v_total_income NUMERIC;
  v_total_refund NUMERIC;
  v_total_withdrawal NUMERIC;
  v_total_orders INTEGER;
  v_refunded_task_ids uuid[];
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 禁用 RLS，允许管理员查看所有数据
  SET LOCAL row_security = off;

  -- 1. 累计充值 (payer_id 是用户自己，用户是付款方)
  SELECT COALESCE(SUM(amount), 0) INTO v_total_recharge
  FROM payment_orders
  WHERE payer_id = p_user_id 
    AND order_type = 'recharge'
    AND status = 'completed';

  -- 4. 累计退款 (refund，用户作为发布者收到退款)
  SELECT COALESCE(SUM(amount), 0) INTO v_total_refund
  FROM payment_orders
  WHERE payee_id = p_user_id 
    AND order_type = 'refund'
    AND status = 'completed';

  -- 获取已退款的任务ID列表
  SELECT ARRAY_AGG(DISTINCT task_id) INTO v_refunded_task_ids
  FROM payment_orders
  WHERE payee_id = p_user_id 
    AND order_type = 'refund'
    AND status = 'completed'
    AND task_id IS NOT NULL;

  -- 2. 实际消费 (deposit 类型，排除已退款的任务)
  SELECT COALESCE(SUM(amount), 0) INTO v_total_spent
  FROM payment_orders
  WHERE payer_id = p_user_id 
    AND order_type = 'deposit'
    AND status = 'completed'
    AND (v_refunded_task_ids IS NULL OR task_id IS NULL OR NOT (task_id = ANY(v_refunded_task_ids)));

  -- 3. 累计收入 (payment 收入，用户作为创作者收款)
  SELECT COALESCE(SUM(amount), 0) INTO v_total_income
  FROM payment_orders
  WHERE payee_id = p_user_id 
    AND order_type = 'payment'
    AND status = 'completed';

  -- 5. 累计提现 (withdrawal，用户是付款方)
  SELECT COALESCE(SUM(amount), 0) INTO v_total_withdrawal
  FROM payment_orders
  WHERE payer_id = p_user_id 
    AND order_type = 'withdrawal'
    AND status = 'completed';

  -- 总订单数
  SELECT COUNT(*) INTO v_total_orders
  FROM payment_orders
  WHERE payer_id = p_user_id OR payee_id = p_user_id;

  -- 构建结果
  v_result := jsonb_build_object(
    'total_recharge', v_total_recharge,
    'total_spent', v_total_spent,
    'total_income', v_total_income,
    'total_refund', v_total_refund,
    'total_withdrawal', v_total_withdrawal,
    'total_orders', v_total_orders,
    'balance', (
      SELECT COALESCE(balance, 0)
      FROM virtual_accounts
      WHERE user_id = p_user_id
    ),
    'frozen_amount', (
      SELECT COALESCE(frozen_amount, 0)
      FROM virtual_accounts
      WHERE user_id = p_user_id
    )
  );

  RETURN v_result;
END;
$function$;