-- 创建财务变动通知触发器函数

-- 1. 支付订单通知函数
CREATE OR REPLACE FUNCTION notify_payment_order()
RETURNS TRIGGER AS $$
DECLARE
  v_user_id UUID;
  v_title TEXT;
  v_content TEXT;
  v_task_title TEXT;
  v_current_balance NUMERIC;
BEGIN
  -- 只处理已完成的订单
  IF NEW.status != 'completed' THEN
    RETURN NEW;
  END IF;

  -- 根据订单类型生成不同的通知
  CASE NEW.order_type
    -- 充值成功通知
    WHEN 'recharge' THEN
      v_user_id := NEW.payer_id;
      v_title := '💎 充值成功';
      
      -- 获取当前余额
      SELECT balance INTO v_current_balance
      FROM virtual_accounts
      WHERE user_id = v_user_id;
      
      v_content := format('充值 ¥%s 已到账，当前余额 ¥%s', 
        NEW.amount, 
        COALESCE(v_current_balance, 0));
      
      INSERT INTO notifications (user_id, type, title, content, related_id)
      VALUES (v_user_id, 'financial', v_title, v_content, NEW.id);

    -- 任务支付成功通知
    WHEN 'deposit' THEN
      v_user_id := NEW.payer_id;
      v_title := '💳 任务支付成功';
      
      -- 获取任务标题
      SELECT title INTO v_task_title
      FROM tasks
      WHERE id = NEW.task_id;
      
      v_content := format('您发布的任务「%s」支付成功，金额 ¥%s 已冻结，等待创作者完成', 
        COALESCE(v_task_title, '未知任务'), 
        NEW.amount);
      
      INSERT INTO notifications (user_id, type, title, content, related_id)
      VALUES (v_user_id, 'financial', v_title, v_content, NEW.task_id);

    -- 退款到账通知
    WHEN 'refund' THEN
      v_user_id := NEW.payer_id;
      v_title := '💵 退款到账';
      
      -- 获取任务标题
      SELECT title INTO v_task_title
      FROM tasks
      WHERE id = NEW.task_id;
      
      v_content := format('任务「%s」已取消，退款 ¥%s 已到账', 
        COALESCE(v_task_title, '未知任务'), 
        NEW.amount);
      
      INSERT INTO notifications (user_id, type, title, content, related_id)
      VALUES (v_user_id, 'financial', v_title, v_content, NEW.task_id);

    ELSE
      -- 其他类型不发送通知
      NULL;
  END CASE;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 任务结算通知函数
CREATE OR REPLACE FUNCTION notify_task_settlement()
RETURNS TRIGGER AS $$
DECLARE
  v_title TEXT;
  v_content TEXT;
  v_task_title TEXT;
BEGIN
  -- 获取任务标题
  SELECT title INTO v_task_title
  FROM tasks
  WHERE id = NEW.task_id;
  
  -- 创作者收入到账通知
  v_title := '💰 任务收入到账';
  v_content := format('您完成的任务「%s」已结算，实际到账 ¥%s（已扣除平台佣金 ¥%s）', 
    COALESCE(v_task_title, '未知任务'),
    NEW.final_amount,
    NEW.commission_amount);
  
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES (NEW.recipient_id, 'financial', v_title, v_content, NEW.task_id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 为payment_orders表创建触发器
DROP TRIGGER IF EXISTS trigger_notify_payment_order ON payment_orders;
CREATE TRIGGER trigger_notify_payment_order
  AFTER INSERT OR UPDATE ON payment_orders
  FOR EACH ROW
  EXECUTE FUNCTION notify_payment_order();

-- 4. 为settlement_logs表创建触发器
DROP TRIGGER IF EXISTS trigger_notify_task_settlement ON settlement_logs;
CREATE TRIGGER trigger_notify_task_settlement
  AFTER INSERT ON settlement_logs
  FOR EACH ROW
  EXECUTE FUNCTION notify_task_settlement();

-- 添加注释
COMMENT ON FUNCTION notify_payment_order() IS '支付订单通知函数：当支付订单完成时发送通知（充值、任务支付、退款）';
COMMENT ON FUNCTION notify_task_settlement() IS '任务结算通知函数：当任务结算完成时通知创作者收入到账';
COMMENT ON TRIGGER trigger_notify_payment_order ON payment_orders IS '支付订单通知触发器：监听payment_orders表的INSERT和UPDATE操作';
COMMENT ON TRIGGER trigger_notify_task_settlement ON settlement_logs IS '任务结算通知触发器：监听settlement_logs表的INSERT操作';