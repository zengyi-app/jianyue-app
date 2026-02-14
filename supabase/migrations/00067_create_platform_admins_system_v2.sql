-- 管理员登录系统重构：手机验证码登录

-- 1. 创建平台管理员表
CREATE TABLE IF NOT EXISTS platform_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'operation_manager', 'content_reviewer', 'dispute_arbitrator')),
  is_active BOOLEAN DEFAULT true,
  last_login_at TIMESTAMPTZ,
  last_login_ip TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 创建短信验证码表
CREATE TABLE IF NOT EXISTS sms_verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('admin_login', 'user_register', 'user_login', 'reset_password')),
  expires_at TIMESTAMPTZ NOT NULL,
  is_used BOOLEAN DEFAULT false,
  used_at TIMESTAMPTZ,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. 创建索引
CREATE INDEX IF NOT EXISTS idx_platform_admins_mobile ON platform_admins(mobile);
CREATE INDEX IF NOT EXISTS idx_platform_admins_active ON platform_admins(is_active);
CREATE INDEX IF NOT EXISTS idx_sms_codes_mobile_purpose ON sms_verification_codes(mobile, purpose);
CREATE INDEX IF NOT EXISTS idx_sms_codes_expires_at ON sms_verification_codes(expires_at);

-- 4. 启用RLS
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE sms_verification_codes ENABLE ROW LEVEL SECURITY;

-- 5. RLS策略（通过应用层控制）
DROP POLICY IF EXISTS "允许查询管理员" ON platform_admins;
CREATE POLICY "允许查询管理员" ON platform_admins FOR SELECT USING (true);

DROP POLICY IF EXISTS "允许更新管理员" ON platform_admins;
CREATE POLICY "允许更新管理员" ON platform_admins FOR UPDATE USING (true);

DROP POLICY IF EXISTS "允许插入验证码" ON sms_verification_codes;
CREATE POLICY "允许插入验证码" ON sms_verification_codes FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "允许查询验证码" ON sms_verification_codes;
CREATE POLICY "允许查询验证码" ON sms_verification_codes FOR SELECT USING (true);

DROP POLICY IF EXISTS "允许更新验证码" ON sms_verification_codes;
CREATE POLICY "允许更新验证码" ON sms_verification_codes FOR UPDATE USING (true);

-- 6. 插入超级管理员（手机号：13881862640）
INSERT INTO platform_admins (mobile, role, is_active)
VALUES ('13881862640', 'super_admin', true)
ON CONFLICT (mobile) DO NOTHING;

-- 7. 将该手机号的普通用户标记为管理员（不删除，保留历史数据）
-- 可以添加一个字段标识该用户已转为管理员
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'is_platform_admin') THEN
    UPDATE profiles SET is_platform_admin = true WHERE phone = '13881862640';
  ELSE
    ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN DEFAULT false;
    UPDATE profiles SET is_platform_admin = true WHERE phone = '13881862640';
  END IF;
END $$;

-- 8. 添加注释
COMMENT ON TABLE platform_admins IS '平台管理员表（独立于普通用户）';
COMMENT ON TABLE sms_verification_codes IS '短信验证码表';
COMMENT ON COLUMN platform_admins.mobile IS '管理员手机号（唯一）';
COMMENT ON COLUMN platform_admins.role IS '管理员角色';
COMMENT ON COLUMN sms_verification_codes.code IS '6位数字验证码';
COMMENT ON COLUMN sms_verification_codes.expires_at IS '验证码过期时间（5分钟）';

-- 9. 创建更新时间触发器
DROP TRIGGER IF EXISTS update_platform_admins_updated_at ON platform_admins;
CREATE TRIGGER update_platform_admins_updated_at BEFORE UPDATE ON platform_admins
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();