-- 修复管理员财务查询函数的权限检查逻辑
-- 改为接受管理员 ID 作为参数，而不是依赖 uid()

-- 1. 修改 admin_get_user_account 函数
DROP FUNCTION IF EXISTS admin_get_user_account(UUID);

CREATE OR REPLACE FUNCTION admin_get_user_account(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
  v_admin_mobile TEXT;
BEGIN
  -- 如果没有传递管理员 ID，尝试从 uid() 获取
  IF p_admin_id IS NULL THEN
    p_admin_id := uid();
  END IF;

  -- 检查调用者是否是管理员
  -- 通过管理员 ID 查找对应的手机号，然后检查是否在 platform_admins 表中
  SELECT phone INTO v_admin_mobile
  FROM profiles
  WHERE id = p_admin_id;

  IF v_admin_mobile IS NULL THEN
    RAISE EXCEPTION '无权限访问：未找到用户信息';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE mobile = v_admin_mobile
    AND is_active = true
  ) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取用户虚拟账户
  SELECT jsonb_build_object(
    'user_id', va.user_id,
    'balance', va.balance,
    'frozen_amount', va.frozen_amount,
    'created_at', va.created_at,
    'updated_at', va.updated_at
  ) INTO v_result
  FROM virtual_accounts va
  WHERE va.user_id = p_user_id;

  -- 如果用户没有虚拟账户，返回默认值
  IF v_result IS NULL THEN
    v_result := jsonb_build_object(
      'user_id', p_user_id,
      'balance', 0,
      'frozen_amount', 0,
      'created_at', NOW(),
      'updated_at', NOW()
    );
  END IF;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_get_user_account IS '管理员获取用户虚拟账户（绕过RLS，支持传递管理员ID）';

-- 2. 修改 admin_get_user_payment_orders 函数
DROP FUNCTION IF EXISTS admin_get_user_payment_orders(UUID, INT, INT);

CREATE OR REPLACE FUNCTION admin_get_user_payment_orders(
  p_user_id UUID,
  p_limit INT DEFAULT 50,
  p_offset INT DEFAULT 0,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
  v_admin_mobile TEXT;
BEGIN
  -- 如果没有传递管理员 ID，尝试从 uid() 获取
  IF p_admin_id IS NULL THEN
    p_admin_id := uid();
  END IF;

  -- 检查调用者是否是管理员
  SELECT phone INTO v_admin_mobile
  FROM profiles
  WHERE id = p_admin_id;

  IF v_admin_mobile IS NULL THEN
    RAISE EXCEPTION '无权限访问：未找到用户信息';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE mobile = v_admin_mobile
    AND is_active = true
  ) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取用户的支付订单
  SELECT jsonb_agg(order_data ORDER BY created_at DESC)
  INTO v_result
  FROM (
    SELECT jsonb_build_object(
      'id', po.id,
      'order_no', po.order_no,
      'order_type', po.order_type,
      'amount', po.amount,
      'actual_amount', po.actual_amount,
      'commission', po.commission,
      'status', po.status,
      'payer_id', po.payer_id,
      'payee_id', po.payee_id,
      'task_id', po.task_id,
      'withdrawal_method', po.withdrawal_method,
      'withdrawal_account', po.withdrawal_account,
      'rejection_reason', po.rejection_reason,
      'notes', po.notes,
      'created_at', po.created_at,
      'updated_at', po.updated_at,
      -- 关联任务信息
      'task', CASE 
        WHEN po.task_id IS NOT NULL THEN
          jsonb_build_object(
            'id', t.id,
            'title', t.title,
            'task_number', t.task_number
          )
        ELSE NULL
      END,
      -- 关联付款人信息
      'payer', CASE 
        WHEN po.payer_id IS NOT NULL THEN
          jsonb_build_object(
            'id', payer.id,
            'nickname', payer.nickname,
            'phone', payer.phone,
            'avatar_url', payer.avatar_url
          )
        ELSE NULL
      END,
      -- 关联收款人信息
      'payee', CASE 
        WHEN po.payee_id IS NOT NULL THEN
          jsonb_build_object(
            'id', payee.id,
            'nickname', payee.nickname,
            'phone', payee.phone,
            'avatar_url', payee.avatar_url
          )
        ELSE NULL
      END
    ) as order_data,
    po.created_at
    FROM payment_orders po
    LEFT JOIN tasks t ON po.task_id = t.id
    LEFT JOIN profiles payer ON po.payer_id = payer.id
    LEFT JOIN profiles payee ON po.payee_id = payee.id
    WHERE po.payer_id = p_user_id OR po.payee_id = p_user_id
    ORDER BY po.created_at DESC
    LIMIT p_limit
    OFFSET p_offset
  ) orders;

  -- 如果没有订单，返回空数组
  IF v_result IS NULL THEN
    v_result := '[]'::jsonb;
  END IF;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_get_user_payment_orders IS '管理员获取用户支付订单（绕过RLS，支持传递管理员ID）';

-- 3. 修改 admin_get_user_financial_stats 函数
DROP FUNCTION IF EXISTS admin_get_user_financial_stats(UUID);

CREATE OR REPLACE FUNCTION admin_get_user_financial_stats(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
  v_balance NUMERIC;
  v_frozen_amount NUMERIC;
  v_total_recharge NUMERIC;
  v_actual_expense NUMERIC;
  v_total_refund NUMERIC;
  v_total_earnings NUMERIC;
  v_total_commission NUMERIC;
  v_admin_mobile TEXT;
BEGIN
  -- 如果没有传递管理员 ID，尝试从 uid() 获取
  IF p_admin_id IS NULL THEN
    p_admin_id := uid();
  END IF;

  -- 检查调用者是否是管理员
  SELECT phone INTO v_admin_mobile
  FROM profiles
  WHERE id = p_admin_id;

  IF v_admin_mobile IS NULL THEN
    RAISE EXCEPTION '无权限访问：未找到用户信息';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE mobile = v_admin_mobile
    AND is_active = true
  ) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取账户余额和冻结金额
  SELECT 
    COALESCE(balance, 0),
    COALESCE(frozen_amount, 0)
  INTO v_balance, v_frozen_amount
  FROM virtual_accounts
  WHERE user_id = p_user_id;

  -- 如果没有虚拟账户，设置默认值
  IF v_balance IS NULL THEN
    v_balance := 0;
    v_frozen_amount := 0;
  END IF;

  -- 累计充值（所有充值订单的总和）
  SELECT COALESCE(SUM(amount), 0)
  INTO v_total_recharge
  FROM payment_orders
  WHERE payer_id = p_user_id
    AND order_type = 'recharge'
    AND status = 'completed';

  -- 实际消费（已完成且未退款的任务支付）
  SELECT COALESCE(SUM(amount), 0)
  INTO v_actual_expense
  FROM payment_orders
  WHERE payer_id = p_user_id
    AND order_type = 'deposit'
    AND status = 'completed'
    AND task_id NOT IN (
      SELECT task_id 
      FROM payment_orders 
      WHERE order_type = 'refund' 
        AND status = 'completed'
        AND payer_id = p_user_id
    );

  -- 累计退款（所有退款订单的总和）
  SELECT COALESCE(SUM(amount), 0)
  INTO v_total_refund
  FROM payment_orders
  WHERE payer_id = p_user_id
    AND order_type = 'refund'
    AND status = 'completed';

  -- 累计收入（作为创作者的收入）
  SELECT COALESCE(SUM(actual_amount), 0)
  INTO v_total_earnings
  FROM payment_orders
  WHERE payee_id = p_user_id
    AND order_type = 'payment'
    AND status = 'completed';

  -- 累计佣金（平台扣除的佣金）
  SELECT COALESCE(SUM(commission), 0)
  INTO v_total_commission
  FROM payment_orders
  WHERE payee_id = p_user_id
    AND order_type = 'payment'
    AND status = 'completed';

  -- 构建返回结果
  v_result := jsonb_build_object(
    'balance', v_balance,
    'frozenAmount', v_frozen_amount,
    'totalRecharge', v_total_recharge,
    'actualExpense', v_actual_expense,
    'totalRefund', v_total_refund,
    'totalEarnings', v_total_earnings,
    'totalCommission', v_total_commission
  );

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_get_user_financial_stats IS '管理员获取用户财务统计（绕过RLS，支持传递管理员ID）';