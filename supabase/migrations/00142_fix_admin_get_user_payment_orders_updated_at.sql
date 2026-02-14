-- 修复 admin_get_user_payment_orders 函数中的 updated_at 字段引用错误
-- payment_orders 表没有 updated_at 字段，应该移除

DROP FUNCTION IF EXISTS admin_get_user_payment_orders(UUID, INT, INT, UUID);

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
      'completed_at', po.completed_at,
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