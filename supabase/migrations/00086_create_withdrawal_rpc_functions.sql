-- 创建提现相关RPC函数

-- 1. 获取用户提现账户列表
CREATE OR REPLACE FUNCTION get_user_withdrawal_accounts(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  account_type TEXT,
  account_name TEXT,
  account_number TEXT,
  bank_name TEXT,
  bank_branch TEXT,
  is_default BOOLEAN,
  is_verified BOOLEAN,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    wa.id,
    wa.account_type,
    wa.account_name,
    -- 脱敏处理：只显示后4位
    CASE 
      WHEN LENGTH(wa.account_number) > 4 
      THEN CONCAT(REPEAT('*', LENGTH(wa.account_number) - 4), RIGHT(wa.account_number, 4))
      ELSE wa.account_number
    END as account_number,
    wa.bank_name,
    wa.bank_branch,
    wa.is_default,
    wa.is_verified,
    wa.created_at
  FROM withdrawal_accounts wa
  WHERE wa.user_id = p_user_id
  ORDER BY wa.is_default DESC, wa.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 添加提现账户
CREATE OR REPLACE FUNCTION add_withdrawal_account(
  p_user_id UUID,
  p_account_type TEXT,
  p_account_name TEXT,
  p_account_number TEXT,
  p_bank_name TEXT DEFAULT NULL,
  p_bank_branch TEXT DEFAULT NULL,
  p_is_default BOOLEAN DEFAULT false
)
RETURNS UUID AS $$
DECLARE
  v_account_id UUID;
  v_existing_count INTEGER;
BEGIN
  -- 检查账户类型
  IF p_account_type NOT IN ('bank_card', 'alipay', 'wechat') THEN
    RAISE EXCEPTION '无效的账户类型';
  END IF;

  -- 检查是否已存在相同账号
  SELECT COUNT(*) INTO v_existing_count
  FROM withdrawal_accounts
  WHERE user_id = p_user_id AND account_number = p_account_number;

  IF v_existing_count > 0 THEN
    RAISE EXCEPTION '该账号已存在';
  END IF;

  -- 如果是第一个账户，自动设为默认
  SELECT COUNT(*) INTO v_existing_count
  FROM withdrawal_accounts
  WHERE user_id = p_user_id;

  IF v_existing_count = 0 THEN
    p_is_default := true;
  END IF;

  -- 插入账户
  INSERT INTO withdrawal_accounts (
    user_id,
    account_type,
    account_name,
    account_number,
    bank_name,
    bank_branch,
    is_default
  ) VALUES (
    p_user_id,
    p_account_type,
    p_account_name,
    p_account_number,
    p_bank_name,
    p_bank_branch,
    p_is_default
  )
  RETURNING id INTO v_account_id;

  RETURN v_account_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 删除提现账户
CREATE OR REPLACE FUNCTION delete_withdrawal_account(
  p_user_id UUID,
  p_account_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_is_default BOOLEAN;
  v_new_default_id UUID;
BEGIN
  -- 检查账户是否属于该用户
  SELECT is_default INTO v_is_default
  FROM withdrawal_accounts
  WHERE id = p_account_id AND user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '账户不存在或无权限';
  END IF;

  -- 删除账户
  DELETE FROM withdrawal_accounts
  WHERE id = p_account_id AND user_id = p_user_id;

  -- 如果删除的是默认账户，将第一个账户设为默认
  IF v_is_default THEN
    SELECT id INTO v_new_default_id
    FROM withdrawal_accounts
    WHERE user_id = p_user_id
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_new_default_id IS NOT NULL THEN
      UPDATE withdrawal_accounts
      SET is_default = true
      WHERE id = v_new_default_id;
    END IF;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 设置默认提现账户
CREATE OR REPLACE FUNCTION set_default_withdrawal_account(
  p_user_id UUID,
  p_account_id UUID
)
RETURNS BOOLEAN AS $$
BEGIN
  -- 检查账户是否属于该用户
  IF NOT EXISTS (
    SELECT 1 FROM withdrawal_accounts
    WHERE id = p_account_id AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION '账户不存在或无权限';
  END IF;

  -- 更新默认账户（触发器会自动处理其他账户）
  UPDATE withdrawal_accounts
  SET is_default = true
  WHERE id = p_account_id AND user_id = p_user_id;

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 创建提现申请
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

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    p_user_id,
    'withdrawal_created',
    '提现申请已提交',
    CONCAT('您的提现申请已提交，金额：¥', p_amount, '，请等待审核'),
    jsonb_build_object('order_id', v_order_id, 'amount', p_amount)
  );

  RETURN v_order_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_user_withdrawal_accounts IS '获取用户提现账户列表（账号脱敏）';
COMMENT ON FUNCTION add_withdrawal_account IS '添加提现账户';
COMMENT ON FUNCTION delete_withdrawal_account IS '删除提现账户';
COMMENT ON FUNCTION set_default_withdrawal_account IS '设置默认提现账户';
COMMENT ON FUNCTION create_withdrawal IS '创建提现申请';