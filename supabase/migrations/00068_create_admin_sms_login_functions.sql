-- 管理员手机验证码登录RPC函数

-- 1. 发送验证码函数（保留接口，目前返回模拟验证码）
CREATE OR REPLACE FUNCTION send_admin_sms_code(
  p_mobile TEXT,
  p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_admin RECORD;
  v_last_send_time TIMESTAMPTZ;
  v_code TEXT;
  v_mock_code TEXT := '123456'; -- 开发阶段使用的模拟验证码
BEGIN
  -- 1. 检查手机号是否是管理员
  SELECT * INTO v_admin
  FROM platform_admins
  WHERE mobile = p_mobile AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '该手机号无权访问管理后台';
  END IF;

  -- 2. 检查发送频率（60秒限制）
  SELECT created_at INTO v_last_send_time
  FROM sms_verification_codes
  WHERE mobile = p_mobile
    AND purpose = 'admin_login'
    AND created_at > NOW() - INTERVAL '60 seconds'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_last_send_time IS NOT NULL THEN
    RAISE EXCEPTION '验证码发送过于频繁，请%秒后再试', 
      CEIL(EXTRACT(EPOCH FROM (v_last_send_time + INTERVAL '60 seconds' - NOW())));
  END IF;

  -- 3. 生成6位数字验证码
  v_code := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');

  -- 4. 保存验证码（5分钟有效期）
  INSERT INTO sms_verification_codes (
    mobile,
    code,
    purpose,
    expires_at,
    ip_address
  ) VALUES (
    p_mobile,
    v_code,
    'admin_login',
    NOW() + INTERVAL '5 minutes',
    p_ip_address
  );

  -- 5. TODO: 调用短信服务发送验证码
  -- 目前开发阶段，直接返回验证码（生产环境应该删除此返回）
  
  RETURN jsonb_build_object(
    'success', true,
    'message', '验证码已发送',
    'mock_code', v_mock_code, -- 开发阶段返回模拟验证码
    'expires_in', 300 -- 5分钟
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 验证码登录函数
CREATE OR REPLACE FUNCTION admin_login_with_sms(
  p_mobile TEXT,
  p_code TEXT,
  p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_admin RECORD;
  v_code_record RECORD;
  v_mock_code TEXT := '123456'; -- 开发阶段的万能验证码
BEGIN
  -- 1. 检查手机号是否是管理员
  SELECT * INTO v_admin
  FROM platform_admins
  WHERE mobile = p_mobile AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '该手机号无权访问管理后台';
  END IF;

  -- 2. 开发阶段：允许使用万能验证码 123456
  IF p_code = v_mock_code THEN
    -- 更新最后登录时间
    UPDATE platform_admins
    SET last_login_at = NOW(),
        last_login_ip = p_ip_address
    WHERE id = v_admin.id;

    -- 记录登录日志
    INSERT INTO admin_operation_logs (
      admin_id, 
      operation_type, 
      target_type, 
      operation_details, 
      ip_address
    ) VALUES (
      v_admin.id,
      'login',
      'admin',
      jsonb_build_object(
        'mobile', p_mobile,
        'login_method', 'sms_mock'
      ),
      p_ip_address
    );

    -- 返回管理员信息
    RETURN jsonb_build_object(
      'success', true,
      'admin', jsonb_build_object(
        'id', v_admin.id,
        'mobile', v_admin.mobile,
        'role', v_admin.role,
        'is_active', v_admin.is_active
      )
    );
  END IF;

  -- 3. 查找有效的验证码
  SELECT * INTO v_code_record
  FROM sms_verification_codes
  WHERE mobile = p_mobile
    AND purpose = 'admin_login'
    AND code = p_code
    AND is_used = false
    AND expires_at > NOW()
  ORDER BY created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION '验证码错误或已过期';
  END IF;

  -- 4. 标记验证码为已使用
  UPDATE sms_verification_codes
  SET is_used = true,
      used_at = NOW()
  WHERE id = v_code_record.id;

  -- 5. 更新最后登录时间
  UPDATE platform_admins
  SET last_login_at = NOW(),
      last_login_ip = p_ip_address
  WHERE id = v_admin.id;

  -- 6. 记录登录日志
  INSERT INTO admin_operation_logs (
    admin_id, 
    operation_type, 
    target_type, 
    operation_details, 
    ip_address
  ) VALUES (
    v_admin.id,
    'login',
    'admin',
    jsonb_build_object(
      'mobile', p_mobile,
      'login_method', 'sms'
    ),
    p_ip_address
  );

  -- 7. 返回管理员信息
  RETURN jsonb_build_object(
    'success', true,
    'admin', jsonb_build_object(
      'id', v_admin.id,
      'mobile', v_admin.mobile,
      'role', v_admin.role,
      'is_active', v_admin.is_active
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 检查管理员权限函数
CREATE OR REPLACE FUNCTION check_admin_permission(
  p_admin_id UUID,
  p_permission TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_admin RECORD;
BEGIN
  -- 获取管理员信息
  SELECT * INTO v_admin
  FROM platform_admins
  WHERE id = p_admin_id AND is_active = true;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- 超级管理员拥有所有权限
  IF v_admin.role = 'super_admin' THEN
    RETURN true;
  END IF;

  -- 其他角色的权限判断
  CASE v_admin.role
    WHEN 'operation_manager' THEN
      RETURN p_permission IN (
        'view_dashboard',
        'view_users',
        'view_tasks',
        'view_disputes',
        'resolve_disputes',
        'view_reviews',
        'approve_content',
        'restrict_users',
        'view_logs'
      );
    WHEN 'content_reviewer' THEN
      RETURN p_permission IN (
        'view_reviews',
        'approve_content',
        'reject_content'
      );
    WHEN 'dispute_arbitrator' THEN
      RETURN p_permission IN (
        'view_disputes',
        'resolve_disputes',
        'communicate_disputes'
      );
    ELSE
      RETURN false;
  END CASE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 获取管理员信息函数
CREATE OR REPLACE FUNCTION get_admin_info(p_admin_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_admin RECORD;
BEGIN
  SELECT * INTO v_admin
  FROM platform_admins
  WHERE id = p_admin_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '管理员不存在或已被禁用';
  END IF;

  RETURN jsonb_build_object(
    'id', v_admin.id,
    'mobile', v_admin.mobile,
    'role', v_admin.role,
    'is_active', v_admin.is_active,
    'last_login_at', v_admin.last_login_at,
    'created_at', v_admin.created_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 清理过期验证码函数（定期清理）
CREATE OR REPLACE FUNCTION cleanup_expired_sms_codes()
RETURNS INTEGER AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  -- 删除7天前的验证码记录
  DELETE FROM sms_verification_codes
  WHERE created_at < NOW() - INTERVAL '7 days';
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  
  RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION send_admin_sms_code IS '发送管理员登录验证码（开发阶段返回模拟验证码123456）';
COMMENT ON FUNCTION admin_login_with_sms IS '管理员手机验证码登录';
COMMENT ON FUNCTION check_admin_permission IS '检查管理员权限';
COMMENT ON FUNCTION get_admin_info IS '获取管理员信息';
COMMENT ON FUNCTION cleanup_expired_sms_codes IS '清理过期验证码';