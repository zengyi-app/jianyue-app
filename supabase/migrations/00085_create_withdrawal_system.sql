-- 创建提现系统

-- 1. 创建提现账户表
CREATE TABLE IF NOT EXISTS withdrawal_accounts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_type TEXT NOT NULL CHECK (account_type IN ('bank_card', 'alipay', 'wechat')),
  account_name TEXT NOT NULL, -- 账户名
  account_number TEXT NOT NULL, -- 账号（加密存储）
  bank_name TEXT, -- 银行名称（仅银行卡）
  bank_branch TEXT, -- 开户行支行（仅银行卡）
  is_default BOOLEAN DEFAULT false,
  is_verified BOOLEAN DEFAULT false, -- 是否已验证（预留）
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, account_number) -- 同一用户不能添加重复账号
);

-- 创建索引
CREATE INDEX idx_withdrawal_accounts_user_id ON withdrawal_accounts(user_id);
CREATE INDEX idx_withdrawal_accounts_is_default ON withdrawal_accounts(user_id, is_default) WHERE is_default = true;

-- 2. 扩展 payment_orders 表（如果字段不存在则添加）
DO $$ 
BEGIN
  -- 添加提现方式字段
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'withdrawal_method') THEN
    ALTER TABLE payment_orders ADD COLUMN withdrawal_method TEXT;
  END IF;

  -- 添加提现账户信息字段
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'withdrawal_account') THEN
    ALTER TABLE payment_orders ADD COLUMN withdrawal_account JSONB;
  END IF;

  -- 添加第三方订单号字段（预留）
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'third_party_order_no') THEN
    ALTER TABLE payment_orders ADD COLUMN third_party_order_no TEXT;
  END IF;

  -- 添加回调数据字段（预留）
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'callback_data') THEN
    ALTER TABLE payment_orders ADD COLUMN callback_data JSONB;
  END IF;

  -- 添加审核/拒绝原因字段
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'rejection_reason') THEN
    ALTER TABLE payment_orders ADD COLUMN rejection_reason TEXT;
  END IF;

  -- 添加审核人字段
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'reviewed_by') THEN
    ALTER TABLE payment_orders ADD COLUMN reviewed_by UUID REFERENCES platform_admins(id);
  END IF;

  -- 添加审核时间字段
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'payment_orders' AND column_name = 'reviewed_at') THEN
    ALTER TABLE payment_orders ADD COLUMN reviewed_at TIMESTAMPTZ;
  END IF;
END $$;

-- 3. 创建提现配置表（系统配置）
CREATE TABLE IF NOT EXISTS withdrawal_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  min_amount NUMERIC DEFAULT 10.00, -- 最低提现金额
  max_amount NUMERIC DEFAULT 50000.00, -- 最高提现金额
  daily_limit NUMERIC DEFAULT 100000.00, -- 每日提现限额
  fee_rate NUMERIC DEFAULT 0.00, -- 手续费率（预留）
  min_fee NUMERIC DEFAULT 0.00, -- 最低手续费（预留）
  auto_approve_threshold NUMERIC DEFAULT 1000.00, -- 自动审核通过阈值（预留）
  require_manual_review BOOLEAN DEFAULT true, -- 是否需要人工审核
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 插入默认配置
INSERT INTO withdrawal_config (min_amount, max_amount, daily_limit, fee_rate, min_fee, require_manual_review)
VALUES (10.00, 50000.00, 100000.00, 0.00, 0.00, true)
ON CONFLICT DO NOTHING;

-- 4. 创建触发器：自动更新 updated_at
CREATE OR REPLACE FUNCTION update_withdrawal_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_withdrawal_accounts_updated_at
  BEFORE UPDATE ON withdrawal_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_withdrawal_accounts_updated_at();

-- 5. 创建触发器：确保每个用户只有一个默认账户
CREATE OR REPLACE FUNCTION ensure_single_default_withdrawal_account()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_default = true THEN
    -- 将该用户的其他账户设为非默认
    UPDATE withdrawal_accounts
    SET is_default = false
    WHERE user_id = NEW.user_id AND id != NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_ensure_single_default_withdrawal_account
  BEFORE INSERT OR UPDATE ON withdrawal_accounts
  FOR EACH ROW
  WHEN (NEW.is_default = true)
  EXECUTE FUNCTION ensure_single_default_withdrawal_account();

-- 添加注释
COMMENT ON TABLE withdrawal_accounts IS '用户提现账户表';
COMMENT ON TABLE withdrawal_config IS '提现系统配置表';
COMMENT ON COLUMN payment_orders.withdrawal_method IS '提现方式：bank_card/alipay/wechat';
COMMENT ON COLUMN payment_orders.withdrawal_account IS '提现账户信息（JSONB）';
COMMENT ON COLUMN payment_orders.third_party_order_no IS '第三方支付订单号（预留）';
COMMENT ON COLUMN payment_orders.callback_data IS '第三方支付回调数据（预留）';
COMMENT ON COLUMN payment_orders.rejection_reason IS '拒绝原因';
COMMENT ON COLUMN payment_orders.reviewed_by IS '审核人ID';
COMMENT ON COLUMN payment_orders.reviewed_at IS '审核时间';