-- 删除旧的 admin_users 表（如果有依赖，需要先处理）
DROP TABLE IF EXISTS public.admin_sessions CASCADE;
DROP TABLE IF EXISTS public.admin_users CASCADE;

-- 创建新的 admin_users 表（基于手机号认证）
CREATE TABLE public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

-- 创建索引
CREATE INDEX idx_admin_users_user_id ON admin_users(user_id);
CREATE INDEX idx_admin_users_role ON admin_users(role);

-- 添加注释
COMMENT ON TABLE admin_users IS '管理员用户表，用于存储具有后台管理权限的用户';
COMMENT ON COLUMN admin_users.user_id IS '关联的普通用户ID（profiles表）';
COMMENT ON COLUMN admin_users.role IS '管理员角色：super_admin（超级管理员）、admin（普通管理员）';
COMMENT ON COLUMN admin_users.is_active IS '是否启用';

-- 插入超级管理员数据（手机号 13881862640，user_id: 94ff622d-2645-458c-8d87-ae506f117af2）
INSERT INTO admin_users (user_id, role, is_active)
VALUES ('94ff622d-2645-458c-8d87-ae506f117af2', 'super_admin', true);

-- 创建 admin_sessions 表，用于存储管理员登录会话
CREATE TABLE public.admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  ip_address TEXT,
  user_agent TEXT
);

-- 创建索引
CREATE INDEX idx_admin_sessions_admin_user_id ON admin_sessions(admin_user_id);
CREATE INDEX idx_admin_sessions_token_hash ON admin_sessions(token_hash);
CREATE INDEX idx_admin_sessions_expires_at ON admin_sessions(expires_at);

-- 添加注释
COMMENT ON TABLE admin_sessions IS '管理员登录会话表，存储admin_token的哈希值';
COMMENT ON COLUMN admin_sessions.token_hash IS 'Token的SHA256哈希值，用于验证';
COMMENT ON COLUMN admin_sessions.expires_at IS 'Token过期时间（24小时）';