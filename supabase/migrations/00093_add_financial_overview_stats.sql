
-- 创建仪表盘资金总览统计函数

CREATE OR REPLACE FUNCTION get_financial_overview_stats()
RETURNS JSON AS $$
DECLARE
  v_user_available_balance NUMERIC;
  v_task_escrow_amount NUMERIC;
  v_withdrawal_frozen_amount NUMERIC;
  v_total_managed_funds NUMERIC;
  v_platform_commission NUMERIC;
BEGIN
  -- 1. 用户可用资金：所有用户的可用余额总和
  SELECT COALESCE(SUM(balance), 0) INTO v_user_available_balance
  FROM virtual_accounts;

  -- 2. 任务担保资金：所有冻结状态的担保金额
  SELECT COALESCE(SUM(amount), 0) INTO v_task_escrow_amount
  FROM escrow_records
  WHERE status = 'frozen';

  -- 3. 提现冻结资金：待审核、审核通过、打款中状态的提现金额
  SELECT COALESCE(SUM(amount), 0) INTO v_withdrawal_frozen_amount
  FROM payment_orders
  WHERE order_type = 'withdrawal'
    AND status IN ('pending', 'approved', 'processing');

  -- 4. 总在管资金 = 用户可用余额 + 任务担保资金 + 提现冻结资金
  v_total_managed_funds := v_user_available_balance + v_task_escrow_amount + v_withdrawal_frozen_amount;

  -- 5. 平台累计佣金：所有结算记录的佣金总和
  SELECT COALESCE(SUM(commission_amount), 0) INTO v_platform_commission
  FROM settlement_logs;

  -- 返回JSON格式的统计数据
  RETURN json_build_object(
    'total_managed_funds', v_total_managed_funds,
    'user_available_balance', v_user_available_balance,
    'task_escrow_amount', v_task_escrow_amount,
    'withdrawal_frozen_amount', v_withdrawal_frozen_amount,
    'platform_commission', v_platform_commission
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加函数注释
COMMENT ON FUNCTION get_financial_overview_stats() IS '获取仪表盘资金总览统计数据';
