
-- 删除旧的 order_type 检查约束
ALTER TABLE payment_orders DROP CONSTRAINT IF EXISTS payment_orders_order_type_check;

-- 添加新的 order_type 检查约束，包含 withdrawal
ALTER TABLE payment_orders ADD CONSTRAINT payment_orders_order_type_check 
  CHECK (order_type IN ('deposit', 'payment', 'refund', 'recharge', 'withdrawal'));

-- 同样更新 status 约束，添加提现相关状态
ALTER TABLE payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;

ALTER TABLE payment_orders ADD CONSTRAINT payment_orders_status_check 
  CHECK (status IN ('pending', 'completed', 'cancelled', 'refunded', 'failed', 'processing'));
