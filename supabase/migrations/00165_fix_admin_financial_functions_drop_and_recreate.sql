-- 删除旧函数
DROP FUNCTION IF EXISTS public.admin_get_user_payment_orders(uuid, uuid, integer, integer);
DROP FUNCTION IF EXISTS public.admin_get_user_financial_stats(uuid, uuid);

-- 重新创建 admin_get_user_payment_orders 函数，使用正确的字段名
CREATE FUNCTION public.admin_get_user_payment_orders(
  p_user_id uuid,
  p_admin_id uuid,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  order_no text,
  task_id uuid,
  payer_id uuid,
  payee_id uuid,
  amount numeric,
  order_type text,
  status text,
  created_at timestamp with time zone,
  completed_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 返回用户的支付订单（作为付款方或收款方）
  RETURN QUERY
  SELECT 
    po.id,
    po.order_no,
    po.task_id,
    po.payer_id,
    po.payee_id,
    po.amount,
    po.order_type,
    po.status,
    po.created_at,
    po.completed_at
  FROM payment_orders po
  WHERE po.payer_id = p_user_id OR po.payee_id = p_user_id
  ORDER BY po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;

-- 重新创建 admin_get_user_financial_stats 函数，使用正确的表和字段
CREATE FUNCTION public.admin_get_user_financial_stats(
  p_user_id uuid,
  p_admin_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB;
  v_total_income NUMERIC;
  v_total_expense NUMERIC;
  v_total_orders INTEGER;
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 计算总收入（作为收款方）
  SELECT COALESCE(SUM(amount), 0) INTO v_total_income
  FROM payment_orders
  WHERE payee_id = p_user_id 
    AND status = 'completed';

  -- 计算总支出（作为付款方）
  SELECT COALESCE(SUM(amount), 0) INTO v_total_expense
  FROM payment_orders
  WHERE payer_id = p_user_id 
    AND status = 'completed';

  -- 计算总订单数
  SELECT COUNT(*) INTO v_total_orders
  FROM payment_orders
  WHERE payer_id = p_user_id OR payee_id = p_user_id;

  -- 构建结果
  v_result := jsonb_build_object(
    'total_income', v_total_income,
    'total_expense', v_total_expense,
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
    ),
    'recent_orders', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', id,
          'order_no', order_no,
          'amount', amount,
          'order_type', order_type,
          'status', status,
          'created_at', created_at
        )
      ), '[]'::jsonb)
      FROM (
        SELECT id, order_no, amount, order_type, status, created_at
        FROM payment_orders
        WHERE payer_id = p_user_id OR payee_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 10
      ) recent
    )
  );

  RETURN v_result;
END;
$function$;