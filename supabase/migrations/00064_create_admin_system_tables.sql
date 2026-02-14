-- 管理员后台系统数据库表结构

-- 1. 管理员用户表
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'content_reviewer', 'dispute_arbitrator', 'operation_manager')),
  is_active BOOLEAN DEFAULT true,
  last_login_at TIMESTAMPTZ,
  last_login_ip TEXT,
  created_by UUID REFERENCES admin_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 纠纷表
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id),
  publisher_id UUID NOT NULL REFERENCES profiles(id),
  creator_id UUID NOT NULL REFERENCES profiles(id),
  dispute_type TEXT NOT NULL CHECK (dispute_type IN ('quality_issue', 'delivery_delay', 'requirement_mismatch', 'communication_issue', 'other')),
  amount NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_communication', 'awaiting_decision', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  
  -- 纠纷详情
  publisher_claim TEXT NOT NULL,
  creator_response TEXT,
  evidence_urls TEXT[],
  
  -- 仲裁信息
  assigned_to UUID REFERENCES admin_users(id),
  decision TEXT CHECK (decision IN ('support_publisher', 'support_creator', 'compromise')),
  decision_reason TEXT,
  refund_amount NUMERIC(10, 2),
  payout_amount NUMERIC(10, 2),
  credit_adjustment JSONB, -- {publisher_adjustment: -5, creator_adjustment: 0}
  
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES admin_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 纠纷沟通记录表
CREATE TABLE IF NOT EXISTS dispute_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL, -- 可以是admin_user或profile
  sender_type TEXT NOT NULL CHECK (sender_type IN ('admin', 'publisher', 'creator')),
  message TEXT NOT NULL,
  attachments TEXT[],
  is_internal BOOLEAN DEFAULT false, -- 管理员内部备注
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. 用户限制记录表
CREATE TABLE IF NOT EXISTS user_restrictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  restriction_type TEXT NOT NULL CHECK (restriction_type IN ('mute', 'restrict_accept', 'restrict_publish', 'ban')),
  reason TEXT NOT NULL,
  duration_hours INTEGER, -- NULL表示永久
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true,
  
  created_by UUID NOT NULL REFERENCES admin_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES admin_users(id),
  revoke_reason TEXT
);

-- 5. 内容审核表
CREATE TABLE IF NOT EXISTS content_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type TEXT NOT NULL CHECK (content_type IN ('task', 'work', 'portfolio', 'report')),
  content_id UUID NOT NULL,
  submitter_id UUID NOT NULL REFERENCES profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_revision')),
  
  -- 审核信息
  content_snapshot JSONB NOT NULL, -- 保存内容快照
  flagged_keywords TEXT[],
  review_notes TEXT,
  rejection_reason TEXT,
  
  reviewed_by UUID REFERENCES admin_users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. 管理员操作日志表
CREATE TABLE IF NOT EXISTS admin_operation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES admin_users(id),
  operation_type TEXT NOT NULL,
  target_type TEXT NOT NULL, -- 'user', 'task', 'dispute', 'content', etc.
  target_id UUID,
  operation_details JSONB NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. 用户举报表
CREATE TABLE IF NOT EXISTS user_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES profiles(id),
  reported_user_id UUID REFERENCES profiles(id),
  reported_content_type TEXT CHECK (reported_content_type IN ('task', 'work', 'comment', 'chat', 'profile')),
  reported_content_id UUID,
  report_reason TEXT NOT NULL,
  report_details TEXT NOT NULL,
  evidence_urls TEXT[],
  
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
  handled_by UUID REFERENCES admin_users(id),
  handle_result TEXT,
  handled_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_disputes_status ON disputes(status);
CREATE INDEX idx_disputes_priority ON disputes(priority);
CREATE INDEX idx_disputes_task_id ON disputes(task_id);
CREATE INDEX idx_disputes_assigned_to ON disputes(assigned_to);
CREATE INDEX idx_dispute_messages_dispute_id ON dispute_messages(dispute_id);
CREATE INDEX idx_user_restrictions_user_id ON user_restrictions(user_id);
CREATE INDEX idx_user_restrictions_active ON user_restrictions(is_active, expires_at);
CREATE INDEX idx_content_reviews_status ON content_reviews(status);
CREATE INDEX idx_content_reviews_content_type ON content_reviews(content_type, content_id);
CREATE INDEX idx_admin_operation_logs_admin_id ON admin_operation_logs(admin_id);
CREATE INDEX idx_admin_operation_logs_created_at ON admin_operation_logs(created_at DESC);
CREATE INDEX idx_user_reports_status ON user_reports(status);
CREATE INDEX idx_user_reports_reported_user_id ON user_reports(reported_user_id);

-- 添加注释
COMMENT ON TABLE admin_users IS '管理员用户表';
COMMENT ON TABLE disputes IS '纠纷表';
COMMENT ON TABLE dispute_messages IS '纠纷沟通记录表';
COMMENT ON TABLE user_restrictions IS '用户限制记录表';
COMMENT ON TABLE content_reviews IS '内容审核表';
COMMENT ON TABLE admin_operation_logs IS '管理员操作日志表';
COMMENT ON TABLE user_reports IS '用户举报表';

-- 创建更新时间触发器
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_admin_users_updated_at BEFORE UPDATE ON admin_users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_disputes_updated_at BEFORE UPDATE ON disputes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();