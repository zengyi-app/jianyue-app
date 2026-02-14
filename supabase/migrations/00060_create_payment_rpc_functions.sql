-- =====================================================
-- 虚拟支付系统RPC函数
-- =====================================================

-- 1. 初始化用户虚拟账户
CREATE OR REPLACE FUNCTION initialize_virtual_account(p_user_id UUID)
RETURNS virtual_accounts AS $$
DECLARE
  v_account virtual_accounts;
BEGIN
  -- 检查账户是否已存在
  SELECT * INTO v_account FROM virtual_accounts WHERE user_id = p_user_id;
  
  IF v_account IS NULL THEN
    -- 创建新账户
    INSERT INTO virtual_accounts (user_id, balance, frozen_amount, total_income, total_expense)
    VALUES (p_user_id, 0, 0, 0, 0)
    RETURNING * INTO v_account;
  END IF;
  
  RETURN v_account;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 虚拟充值（用于测试）
CREATE OR REPLACE FUNCTION virtual_recharge(
  p_user_id UUID,
  p_amount DECIMAL
)
RETURNS JSON AS $$
DECLARE
  v_account virtual_accounts;
  v_order payment_orders;
  v_order_no TEXT;
BEGIN
  -- 参数校验
  IF p_amount <= 0 THEN
    RAISE EXCEPTION '充值金额必须大于0';
  END IF;
  
  -- 初始化账户（如果不存在）
  PERFORM initialize_virtual_account(p_user_id);
  
  -- 生成订单号
  v_order_no := generate_order_no();
  
  -- 创建充值订单
  INSERT INTO payment_orders (
    order_no, payer_id, amount, commission, actual_amount, 
    order_type, status, completed_at, notes
  ) VALUES (
    v_order_no, p_user_id, p_amount, 0, p_amount,
    'recharge', 'completed', NOW(), '虚拟充值'
  ) RETURNING * INTO v_order;
  
  -- 更新账户余额
  UPDATE virtual_accounts
  SET 
    balance = balance + p_amount,
    total_income = total_income + p_amount,
    updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING * INTO v_account;
  
  RETURN json_build_object(
    'success', true,
    'order', row_to_json(v_order),
    'account', row_to_json(v_account)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 发布任务并支付（冻结资金）
CREATE OR REPLACE FUNCTION task_payment_deposit(
  p_task_id UUID,
  p_payer_id UUID,
  p_amount DECIMAL
)
RETURNS JSON AS $$
DECLARE
  v_account virtual_accounts;
  v_order payment_orders;
  v_escrow escrow_records;
  v_order_no TEXT;
  v_available_balance DECIMAL;
BEGIN
  -- 参数校验
  IF p_amount <= 0 THEN
    RAISE EXCEPTION '支付金额必须大于0';
  END IF;
  
  -- 初始化账户（如果不存在）
  PERFORM initialize_virtual_account(p_payer_id);
  
  -- 获取账户信息并锁定行
  SELECT * INTO v_account 
  FROM virtual_accounts 
  WHERE user_id = p_payer_id
  FOR UPDATE;
  
  -- 检查余额是否充足
  v_available_balance := v_account.balance;
  IF v_available_balance < p_amount THEN
    RAISE EXCEPTION '余额不足，当前可用余额：%，需要支付：%', v_available_balance, p_amount;
  END IF;
  
  -- 生成订单号
  v_order_no := generate_order_no();
  
  -- 创建支付订单
  INSERT INTO payment_orders (
    order_no, task_id, payer_id, amount, commission, actual_amount,
    order_type, status, completed_at, notes
  ) VALUES (
    v_order_no, p_task_id, p_payer_id, p_amount, 0, p_amount,
    'deposit', 'completed', NOW(), '任务担保支付'
  ) RETURNING * INTO v_order;
  
  -- 扣减余额，增加冻结金额
  UPDATE virtual_accounts
  SET 
    balance = balance - p_amount,
    frozen_amount = frozen_amount + p_amount,
    total_expense = total_expense + p_amount,
    updated_at = NOW()
  WHERE user_id = p_payer_id
  RETURNING * INTO v_account;
  
  -- 创建担保记录
  INSERT INTO escrow_records (
    task_id, payment_order_id, amount, status, frozen_at, notes
  ) VALUES (
    p_task_id, v_order.id, p_amount, 'frozen', NOW(), '任务资金担保'
  ) RETURNING * INTO v_escrow;
  
  -- 更新任务支付状态
  UPDATE tasks
  SET payment_status = 'in_escrow'
  WHERE id = p_task_id;
  
  RETURN json_build_object(
    'success', true,
    'order', row_to_json(v_order),
    'escrow', row_to_json(v_escrow),
    'account', row_to_json(v_account)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 任务完成结算（解冻并支付给创作者）
CREATE OR REPLACE FUNCTION task_payment_settle(
  p_task_id UUID,
  p_payee_id UUID
)
RETURNS JSON AS $$
DECLARE
  v_task tasks;
  v_escrow escrow_records;
  v_payer_account virtual_accounts;
  v_payee_account virtual_accounts;
  v_order payment_orders;
  v_settlement settlement_logs;
  v_order_no TEXT;
  v_commission_rate DECIMAL := 0.05; -- 5%平台佣金
  v_commission_amount DECIMAL;
  v_final_amount DECIMAL;
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = p_task_id;
  IF v_task IS NULL THEN
    RAISE EXCEPTION '任务不存在';
  END IF;
  
  -- 获取担保记录并锁定
  SELECT * INTO v_escrow
  FROM escrow_records
  WHERE task_id = p_task_id AND status = 'frozen'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;
  
  IF v_escrow IS NULL THEN
    RAISE EXCEPTION '未找到冻结的担保记录';
  END IF;
  
  -- 计算佣金和实际到账金额
  v_commission_amount := v_escrow.amount * v_commission_rate;
  v_final_amount := v_escrow.amount - v_commission_amount;
  
  -- 初始化收款方账户
  PERFORM initialize_virtual_account(p_payee_id);
  
  -- 锁定付款方和收款方账户
  SELECT * INTO v_payer_account
  FROM virtual_accounts
  WHERE user_id = v_task.publisher_id
  FOR UPDATE;
  
  SELECT * INTO v_payee_account
  FROM virtual_accounts
  WHERE user_id = p_payee_id
  FOR UPDATE;
  
  -- 生成订单号
  v_order_no := generate_order_no();
  
  -- 创建支付订单
  INSERT INTO payment_orders (
    order_no, task_id, payer_id, payee_id, 
    amount, commission, actual_amount,
    order_type, status, completed_at, notes
  ) VALUES (
    v_order_no, p_task_id, v_task.publisher_id, p_payee_id,
    v_escrow.amount, v_commission_amount, v_final_amount,
    'payment', 'completed', NOW(), '任务完成结算'
  ) RETURNING * INTO v_order;
  
  -- 扣减付款方冻结金额
  UPDATE virtual_accounts
  SET 
    frozen_amount = frozen_amount - v_escrow.amount,
    updated_at = NOW()
  WHERE user_id = v_task.publisher_id;
  
  -- 增加收款方余额
  UPDATE virtual_accounts
  SET 
    balance = balance + v_final_amount,
    total_income = total_income + v_final_amount,
    updated_at = NOW()
  WHERE user_id = p_payee_id
  RETURNING * INTO v_payee_account;
  
  -- 更新担保记录
  UPDATE escrow_records
  SET 
    status = 'released',
    released_at = NOW(),
    notes = '任务完成，资金已结算'
  WHERE id = v_escrow.id;
  
  -- 创建结算日志
  INSERT INTO settlement_logs (
    task_id, payment_order_id, recipient_id,
    original_amount, commission_rate, commission_amount, final_amount,
    settled_at, notes
  ) VALUES (
    p_task_id, v_order.id, p_payee_id,
    v_escrow.amount, v_commission_rate, v_commission_amount, v_final_amount,
    NOW(), '任务完成结算'
  ) RETURNING * INTO v_settlement;
  
  -- 更新任务支付状态
  UPDATE tasks
  SET payment_status = 'settled'
  WHERE id = p_task_id;
  
  RETURN json_build_object(
    'success', true,
    'order', row_to_json(v_order),
    'settlement', row_to_json(v_settlement),
    'payee_account', row_to_json(v_payee_account)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 任务取消退款（解冻并退回发布者）
CREATE OR REPLACE FUNCTION task_payment_refund(
  p_task_id UUID
)
RETURNS JSON AS $$
DECLARE
  v_task tasks;
  v_escrow escrow_records;
  v_account virtual_accounts;
  v_order payment_orders;
  v_order_no TEXT;
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = p_task_id;
  IF v_task IS NULL THEN
    RAISE EXCEPTION '任务不存在';
  END IF;
  
  -- 获取担保记录并锁定
  SELECT * INTO v_escrow
  FROM escrow_records
  WHERE task_id = p_task_id AND status = 'frozen'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;
  
  IF v_escrow IS NULL THEN
    RAISE EXCEPTION '未找到冻结的担保记录';
  END IF;
  
  -- 锁定账户
  SELECT * INTO v_account
  FROM virtual_accounts
  WHERE user_id = v_task.publisher_id
  FOR UPDATE;
  
  -- 生成订单号
  v_order_no := generate_order_no();
  
  -- 创建退款订单
  INSERT INTO payment_orders (
    order_no, task_id, payer_id, payee_id,
    amount, commission, actual_amount,
    order_type, status, completed_at, notes
  ) VALUES (
    v_order_no, p_task_id, v_task.publisher_id, v_task.publisher_id,
    v_escrow.amount, 0, v_escrow.amount,
    'refund', 'completed', NOW(), '任务取消退款'
  ) RETURNING * INTO v_order;
  
  -- 扣减冻结金额，增加余额
  UPDATE virtual_accounts
  SET 
    frozen_amount = frozen_amount - v_escrow.amount,
    balance = balance + v_escrow.amount,
    updated_at = NOW()
  WHERE user_id = v_task.publisher_id
  RETURNING * INTO v_account;
  
  -- 更新担保记录
  UPDATE escrow_records
  SET 
    status = 'refunded',
    released_at = NOW(),
    notes = '任务取消，资金已退回'
  WHERE id = v_escrow.id;
  
  -- 更新任务支付状态
  UPDATE tasks
  SET payment_status = 'refunded'
  WHERE id = p_task_id;
  
  RETURN json_build_object(
    'success', true,
    'order', row_to_json(v_order),
    'account', row_to_json(v_account)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 查询用户账户信息
CREATE OR REPLACE FUNCTION get_user_account(p_user_id UUID)
RETURNS JSON AS $$
DECLARE
  v_account virtual_accounts;
BEGIN
  -- 初始化账户（如果不存在）
  v_account := initialize_virtual_account(p_user_id);
  
  RETURN row_to_json(v_account);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION initialize_virtual_account IS '初始化用户虚拟账户';
COMMENT ON FUNCTION virtual_recharge IS '虚拟充值（测试用）';
COMMENT ON FUNCTION task_payment_deposit IS '发布任务并支付（冻结资金）';
COMMENT ON FUNCTION task_payment_settle IS '任务完成结算（解冻并支付给创作者）';
COMMENT ON FUNCTION task_payment_refund IS '任务取消退款（解冻并退回发布者）';
COMMENT ON FUNCTION get_user_account IS '查询用户账户信息';