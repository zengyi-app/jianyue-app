-- 管理员后台RLS策略和函数

-- 启用RLS
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_operation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_reports ENABLE ROW LEVEL SECURITY;

-- 管理员用户RLS策略（只有超级管理员可以管理管理员账户）
CREATE POLICY "超级管理员可以查看所有管理员" ON admin_users
  FOR SELECT USING (true); -- 通过应用层控制

CREATE POLICY "超级管理员可以创建管理员" ON admin_users
  FOR INSERT WITH CHECK (true); -- 通过应用层控制

CREATE POLICY "超级管理员可以更新管理员" ON admin_users
  FOR UPDATE USING (true); -- 通过应用层控制

-- 纠纷RLS策略（所有管理员可以查看，仲裁员和运营管理员可以处理）
CREATE POLICY "管理员可以查看所有纠纷" ON disputes
  FOR SELECT USING (true);

CREATE POLICY "管理员可以创建纠纷" ON disputes
  FOR INSERT WITH CHECK (true);

CREATE POLICY "管理员可以更新纠纷" ON disputes
  FOR UPDATE USING (true);

-- 纠纷消息RLS策略
CREATE POLICY "管理员可以查看纠纷消息" ON dispute_messages
  FOR ALL USING (true);

-- 用户限制RLS策略
CREATE POLICY "管理员可以查看用户限制" ON user_restrictions
  FOR ALL USING (true);

-- 内容审核RLS策略
CREATE POLICY "管理员可以查看内容审核" ON content_reviews
  FOR ALL USING (true);

-- 操作日志RLS策略（只读）
CREATE POLICY "管理员可以查看操作日志" ON admin_operation_logs
  FOR SELECT USING (true);

CREATE POLICY "系统可以插入操作日志" ON admin_operation_logs
  FOR INSERT WITH CHECK (true);

-- 用户举报RLS策略
CREATE POLICY "管理员可以查看用户举报" ON user_reports
  FOR ALL USING (true);

-- 1. 管理员登录函数
CREATE OR REPLACE FUNCTION admin_login(
  p_username TEXT,
  p_password TEXT,
  p_ip_address TEXT DEFAULT NULL
)
RETURNS TABLE (
  admin_id UUID,
  username TEXT,
  email TEXT,
  full_name TEXT,
  role TEXT,
  is_active BOOLEAN
) AS $$
DECLARE
  v_admin RECORD;
BEGIN
  -- 查找管理员
  SELECT * INTO v_admin
  FROM admin_users
  WHERE admin_users.username = p_username
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '用户名或密码错误';
  END IF;

  -- 验证密码（实际应用中应该使用加密密码）
  -- 这里简化处理，实际应该使用 crypt() 函数
  IF v_admin.password_hash != p_password THEN
    RAISE EXCEPTION '用户名或密码错误';
  END IF;

  -- 更新最后登录时间和IP
  UPDATE admin_users
  SET last_login_at = NOW(),
      last_login_ip = p_ip_address
  WHERE id = v_admin.id;

  -- 记录登录日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, operation_details, ip_address)
  VALUES (
    v_admin.id,
    'login',
    'admin',
    jsonb_build_object('username', p_username),
    p_ip_address
  );

  -- 返回管理员信息
  RETURN QUERY
  SELECT 
    v_admin.id,
    v_admin.username,
    v_admin.email,
    v_admin.full_name,
    v_admin.role,
    v_admin.is_active;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 创建纠纷函数
CREATE OR REPLACE FUNCTION create_dispute(
  p_task_id UUID,
  p_publisher_id UUID,
  p_creator_id UUID,
  p_dispute_type TEXT,
  p_amount NUMERIC,
  p_publisher_claim TEXT,
  p_evidence_urls TEXT[] DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_dispute_id UUID;
  v_priority TEXT;
BEGIN
  -- 计算优先级
  IF p_amount > 5000 THEN
    v_priority := 'urgent';
  ELSIF p_amount > 2000 THEN
    v_priority := 'high';
  ELSE
    v_priority := 'normal';
  END IF;

  -- 创建纠纷
  INSERT INTO disputes (
    task_id,
    publisher_id,
    creator_id,
    dispute_type,
    amount,
    priority,
    publisher_claim,
    evidence_urls
  ) VALUES (
    p_task_id,
    p_publisher_id,
    p_creator_id,
    p_dispute_type,
    p_amount,
    v_priority,
    p_publisher_claim,
    p_evidence_urls
  ) RETURNING id INTO v_dispute_id;

  -- 通知双方
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES 
    (p_publisher_id, 'task_update', '纠纷已提交', '您提交的纠纷已受理，平台将尽快处理', p_task_id),
    (p_creator_id, 'task_update', '收到纠纷通知', '任务发布者对本任务提出了纠纷，请等待平台处理', p_task_id);

  RETURN v_dispute_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 纠纷裁决函数
CREATE OR REPLACE FUNCTION resolve_dispute(
  p_dispute_id UUID,
  p_admin_id UUID,
  p_decision TEXT,
  p_decision_reason TEXT,
  p_refund_amount NUMERIC DEFAULT NULL,
  p_payout_amount NUMERIC DEFAULT NULL,
  p_credit_adjustment JSONB DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_dispute RECORD;
  v_task RECORD;
BEGIN
  -- 获取纠纷信息
  SELECT * INTO v_dispute FROM disputes WHERE id = p_dispute_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '纠纷不存在';
  END IF;

  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = v_dispute.task_id;

  -- 更新纠纷状态
  UPDATE disputes
  SET 
    status = 'resolved',
    decision = p_decision,
    decision_reason = p_decision_reason,
    refund_amount = p_refund_amount,
    payout_amount = p_payout_amount,
    credit_adjustment = p_credit_adjustment,
    resolved_at = NOW(),
    resolved_by = p_admin_id
  WHERE id = p_dispute_id;

  -- 处理资金
  CASE p_decision
    WHEN 'support_publisher' THEN
      -- 全额退款给发布者
      -- 这里应该调用退款函数
      NULL;
    WHEN 'support_creator' THEN
      -- 全额支付给创作者
      -- 这里应该调用结算函数
      NULL;
    WHEN 'compromise' THEN
      -- 按比例分配
      -- 这里应该调用分账函数
      NULL;
  END CASE;

  -- 调整信用分
  IF p_credit_adjustment IS NOT NULL THEN
    IF (p_credit_adjustment->>'publisher_adjustment')::INTEGER != 0 THEN
      -- 调整发布者信用分
      NULL;
    END IF;
    IF (p_credit_adjustment->>'creator_adjustment')::INTEGER != 0 THEN
      -- 调整创作者信用分
      NULL;
    END IF;
  END IF;

  -- 通知双方
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES 
    (v_dispute.publisher_id, 'task_update', '纠纷已裁决', format('您的纠纷已处理完成，裁决结果：%s', p_decision_reason), v_dispute.task_id),
    (v_dispute.creator_id, 'task_update', '纠纷已裁决', format('纠纷已处理完成，裁决结果：%s', p_decision_reason), v_dispute.task_id);

  -- 记录操作日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (
    p_admin_id,
    'resolve_dispute',
    'dispute',
    p_dispute_id,
    jsonb_build_object(
      'decision', p_decision,
      'refund_amount', p_refund_amount,
      'payout_amount', p_payout_amount
    )
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 限制用户函数
CREATE OR REPLACE FUNCTION restrict_user(
  p_user_id UUID,
  p_admin_id UUID,
  p_restriction_type TEXT,
  p_reason TEXT,
  p_duration_hours INTEGER DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_restriction_id UUID;
  v_expires_at TIMESTAMPTZ;
BEGIN
  -- 计算过期时间
  IF p_duration_hours IS NOT NULL THEN
    v_expires_at := NOW() + (p_duration_hours || ' hours')::INTERVAL;
  END IF;

  -- 创建限制记录
  INSERT INTO user_restrictions (
    user_id,
    restriction_type,
    reason,
    duration_hours,
    expires_at,
    created_by
  ) VALUES (
    p_user_id,
    p_restriction_type,
    p_reason,
    p_duration_hours,
    v_expires_at,
    p_admin_id
  ) RETURNING id INTO v_restriction_id;

  -- 通知用户
  INSERT INTO notifications (user_id, type, title, content)
  VALUES (
    p_user_id,
    'task_update',
    '账户受限通知',
    format('您的账户因 %s 被限制，限制类型：%s', p_reason, p_restriction_type)
  );

  -- 记录操作日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (
    p_admin_id,
    'restrict_user',
    'user',
    p_user_id,
    jsonb_build_object(
      'restriction_type', p_restriction_type,
      'reason', p_reason,
      'duration_hours', p_duration_hours
    )
  );

  RETURN v_restriction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 检查用户限制函数
CREATE OR REPLACE FUNCTION check_user_restrictions(p_user_id UUID)
RETURNS TABLE (
  restriction_type TEXT,
  reason TEXT,
  expires_at TIMESTAMPTZ
) AS $$
BEGIN
  -- 自动过期已到期的限制
  UPDATE user_restrictions
  SET is_active = false
  WHERE user_id = p_user_id
    AND is_active = true
    AND expires_at IS NOT NULL
    AND expires_at < NOW();

  -- 返回当前有效的限制
  RETURN QUERY
  SELECT 
    ur.restriction_type,
    ur.reason,
    ur.expires_at
  FROM user_restrictions ur
  WHERE ur.user_id = p_user_id
    AND ur.is_active = true
  ORDER BY ur.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION admin_login IS '管理员登录函数';
COMMENT ON FUNCTION create_dispute IS '创建纠纷函数';
COMMENT ON FUNCTION resolve_dispute IS '纠纷裁决函数';
COMMENT ON FUNCTION restrict_user IS '限制用户函数';
COMMENT ON FUNCTION check_user_restrictions IS '检查用户限制函数';