-- =====================================================
-- 虚拟支付与担保交易系统
-- =====================================================

-- 1. 虚拟账户表
CREATE TABLE IF NOT EXISTS virtual_accounts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  frozen_amount DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (frozen_amount >= 0),
  total_income DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (total_income >= 0),
  total_expense DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (total_expense >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. 支付订单表
CREATE TABLE IF NOT EXISTS payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT UNIQUE NOT NULL,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  payer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  commission DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (commission >= 0),
  actual_amount DECIMAL(10, 2) NOT NULL CHECK (actual_amount >= 0),
  order_type TEXT NOT NULL CHECK (order_type IN ('deposit', 'payment', 'refund', 'recharge')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled', 'refunded')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 3. 担保记录表
CREATE TABLE IF NOT EXISTS escrow_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  payment_order_id UUID NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'frozen' CHECK (status IN ('frozen', 'released', 'refunded')),
  frozen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. 结算日志表
CREATE TABLE IF NOT EXISTS settlement_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  payment_order_id UUID NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_amount DECIMAL(10, 2) NOT NULL CHECK (original_amount > 0),
  commission_rate DECIMAL(5, 4) NOT NULL DEFAULT 0.05 CHECK (commission_rate >= 0 AND commission_rate <= 1),
  commission_amount DECIMAL(10, 2) NOT NULL CHECK (commission_amount >= 0),
  final_amount DECIMAL(10, 2) NOT NULL CHECK (final_amount >= 0),
  settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. 扩展tasks表，添加支付相关字段
ALTER TABLE tasks 
ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'in_escrow', 'settled', 'refunded'));

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_virtual_accounts_user_id ON virtual_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_task_id ON payment_orders(task_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_payer_id ON payment_orders(payer_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_payee_id ON payment_orders(payee_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_order_no ON payment_orders(order_no);
CREATE INDEX IF NOT EXISTS idx_escrow_records_task_id ON escrow_records(task_id);
CREATE INDEX IF NOT EXISTS idx_settlement_logs_task_id ON settlement_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_settlement_logs_recipient_id ON settlement_logs(recipient_id);
CREATE INDEX IF NOT EXISTS idx_tasks_payment_status ON tasks(payment_status);

-- 创建更新时间触发器
CREATE OR REPLACE FUNCTION update_virtual_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_virtual_accounts_updated_at
BEFORE UPDATE ON virtual_accounts
FOR EACH ROW
EXECUTE FUNCTION update_virtual_accounts_updated_at();

-- =====================================================
-- RLS策略
-- =====================================================

-- 虚拟账户表RLS
ALTER TABLE virtual_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "用户可查看自己的虚拟账户"
ON virtual_accounts FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "系统可创建虚拟账户"
ON virtual_accounts FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

-- 支付订单表RLS
ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "用户可查看自己相关的支付订单"
ON payment_orders FOR SELECT
TO authenticated
USING (payer_id = auth.uid() OR payee_id = auth.uid());

-- 担保记录表RLS
ALTER TABLE escrow_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "用户可查看自己任务的担保记录"
ON escrow_records FOR SELECT
TO authenticated
USING (
  task_id IN (
    SELECT id FROM tasks 
    WHERE publisher_id = auth.uid() OR selected_creator_id = auth.uid()
  )
);

-- 结算日志表RLS
ALTER TABLE settlement_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "用户可查看自己的结算日志"
ON settlement_logs FOR SELECT
TO authenticated
USING (recipient_id = auth.uid());

-- =====================================================
-- 生成订单号函数
-- =====================================================
CREATE OR REPLACE FUNCTION generate_order_no()
RETURNS TEXT AS $$
DECLARE
  order_no TEXT;
  date_part TEXT;
  sequence_part TEXT;
BEGIN
  -- 获取当前日期（东八区）
  date_part := TO_CHAR((NOW() AT TIME ZONE 'Asia/Shanghai'), 'YYYYMMDD');
  
  -- 生成6位随机数
  sequence_part := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  
  -- 组合订单号：JY + 日期 + 随机数
  order_no := 'JY' || date_part || sequence_part;
  
  RETURN order_no;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE virtual_accounts IS '虚拟账户表：记录用户余额与冻结资金';
COMMENT ON TABLE payment_orders IS '支付订单表：记录所有资金流水';
COMMENT ON TABLE escrow_records IS '担保记录表：托管冻结与解冻过程';
COMMENT ON TABLE settlement_logs IS '结算日志表：记录分账明细';