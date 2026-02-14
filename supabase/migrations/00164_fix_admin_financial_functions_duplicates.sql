-- 删除所有 admin_get_user_payment_orders 函数的重载版本
DROP FUNCTION IF EXISTS public.admin_get_user_payment_orders(uuid, integer, integer, uuid);
DROP FUNCTION IF EXISTS public.admin_get_user_payment_orders(uuid, uuid, integer, integer);

-- 重新创建唯一的 admin_get_user_payment_orders 函数
CREATE OR REPLACE FUNCTION public.admin_get_user_payment_orders(
  p_user_id uuid,
  p_admin_id uuid,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  user_id uuid,
  order_type text,
  amount numeric,
  status text,
  payment_method text,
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

  -- 返回用户的支付订单
  RETURN QUERY
  SELECT 
    po.id,
    po.user_id,
    po.order_type,
    po.amount,
    po.status,
    po.payment_method,
    po.created_at,
    po.completed_at
  FROM payment_orders po
  WHERE po.user_id = p_user_id
  ORDER BY po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;

-- 修复 admin_get_user_financial_stats 函数
CREATE OR REPLACE FUNCTION public.admin_get_user_financial_stats(
  p_user_id uuid,
  p_admin_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB;
BEGIN
  -- 检查是否传递了管理员 ID
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION '未提供管理员ID';
  END IF;

  -- 检查调用者是否是管理员
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取用户的财务统计数据
  SELECT jsonb_build_object(
    'total_income', COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0),
    'total_expense', COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0),
    'total_transactions', COUNT(*),
    'recent_transactions', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', id,
          'amount', amount,
          'transaction_type', transaction_type,
          'created_at', created_at
        )
      )
      FROM (
        SELECT id, amount, transaction_type, created_at
        FROM virtual_account_transactions
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 10
      ) recent
    )
  ) INTO v_result
  FROM virtual_account_transactions
  WHERE user_id = p_user_id;

  RETURN v_result;
END;
$function$;