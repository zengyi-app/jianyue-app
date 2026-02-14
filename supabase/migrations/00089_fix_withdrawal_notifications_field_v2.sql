
-- 修复提现RPC函数中的通知字段名称
-- 将 data 改为 metadata

-- 先删除旧函数
DROP FUNCTION IF EXISTS create_withdrawal(UUID, UUID, NUMERIC);
DROP FUNCTION IF EXISTS cancel_withdrawal(UUID, UUID);

-- 5. 创建提现申请（修复版）
CREATE OR REPLACE FUNCTION create_withdrawal(
  p_user_id UUID,
  p_account_id UUID,
  p_amount NUMERIC
)
RETURNS UUID AS $$
DECLARE
  v_order_id UUID;
  v_order_no TEXT;
  v_user_balance NUMERIC;
  v_frozen_amount NUMERIC;
  v_available_balance NUMERIC;
  v_config RECORD;
  v_account RECORD;
  v_today_withdrawal NUMERIC;
BEGIN
  -- 获取提现配置
  SELECT * INTO v_config FROM withdrawal_config LIMIT 1;

  -- 检查提现金额
  IF p_amount < v_config.min_amount THEN
    RAISE EXCEPTION '提现金额不能低于最低限额：¥%', v_config.min_amount;
  END IF;

  IF p_amount > v_config.max_amount THEN
    RAISE EXCEPTION '提现金额不能超过最高限额：¥%', v_config.max_amount;
  END IF;

  -- 获取用户余额
  SELECT balance, frozen_amount INTO v_user_balance, v_frozen_amount
  FROM virtual_accounts
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '账户不存在';
  END IF;

  -- 计算可用余额
  v_available_balance := v_user_balance - v_frozen_amount;

  IF v_available_balance < p_amount THEN
    RAISE EXCEPTION '余额不足，可用余额：¥%', v_available_balance;
  END IF;

  -- 检查今日提现额度
  SELECT COALESCE(SUM(amount), 0) INTO v_today_withdrawal
  FROM payment_orders
  WHERE payer_id = p_user_id
    AND order_type = 'withdrawal'
    AND status IN ('pending', 'processing', 'completed')
    AND created_at >= CURRENT_DATE;

  IF v_today_withdrawal + p_amount > v_config.daily_limit THEN
    RAISE EXCEPTION '超过每日提现限额：¥%', v_config.daily_limit;
  END IF;

  -- 获取提现账户信息
  SELECT * INTO v_account
  FROM withdrawal_accounts
  WHERE id = p_account_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '提现账户不存在';
  END IF;

  -- 生成订单号
  v_order_no := 'WD' || TO_CHAR(NOW(), 'YYYYMMDD') || LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

  -- 创建提现订单
  INSERT INTO payment_orders (
    order_no,
    payer_id,
    amount,
    commission,
    actual_amount,
    order_type,
    status,
    withdrawal_method,
    withdrawal_account
  ) VALUES (
    v_order_no,
    p_user_id,
    p_amount,
    0, -- 当前不收手续费
    p_amount,
    'withdrawal',
    'pending',
    v_account.account_type,
    jsonb_build_object(
      'account_id', v_account.id,
      'account_type', v_account.account_type,
      'account_name', v_account.account_name,
      'account_number', v_account.account_number,
      'bank_name', v_account.bank_name,
      'bank_branch', v_account.bank_branch
    )
  )
  RETURNING id INTO v_order_id;

  -- 扣除用户余额
  UPDATE virtual_accounts
  SET balance = balance - p_amount
  WHERE user_id = p_user_id;

  -- 发送通知（修复：使用 metadata 而不是 data）
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    p_user_id,
    'withdrawal_created',
    '提现申请已提交',
    CONCAT('您的提现申请已提交，金额：¥', p_amount, '，请等待审核'),
    v_order_id,
    'payment_order',
    jsonb_build_object('order_id', v_order_id, 'amount', p_amount)
  );

  RETURN v_order_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 取消提现申请（修复版）
CREATE OR REPLACE FUNCTION cancel_withdrawal(
  p_user_id UUID,
  p_order_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- 获取订单信息
  SELECT * INTO v_order
  FROM payment_orders
  WHERE id = p_order_id
    AND payer_id = p_user_id
    AND order_type = 'withdrawal'
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION '订单不存在或无法取消';
  END IF;

  -- 更新订单状态
  UPDATE payment_orders
  SET status = 'cancelled'
  WHERE id = p_order_id;

  -- 退回余额
  UPDATE virtual_accounts
  SET balance = balance + v_order.amount
  WHERE user_id = p_user_id;

  -- 发送通知（修复：使用 metadata 而不是 data）
  INSERT INTO notifications (user_id, type, title, content, related_id, related_type, metadata)
  VALUES (
    p_user_id,
    'withdrawal_cancelled',
    '提现已取消',
    CONCAT('您的提现申请已取消，金额：¥', v_order.amount, ' 已退回账户'),
    p_order_id,
    'payment_order',
    jsonb_build_object('order_id', p_order_id, 'amount', v_order.amount)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
