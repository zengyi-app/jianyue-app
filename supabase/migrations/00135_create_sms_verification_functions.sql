-- 创建索引（使用正确的字段名）
CREATE INDEX IF NOT EXISTS idx_sms_codes_mobile_purpose ON sms_verification_codes(mobile, purpose);
CREATE INDEX IF NOT EXISTS idx_sms_codes_expires_at ON sms_verification_codes(expires_at);

-- 发送短信验证码函数
CREATE OR REPLACE FUNCTION send_sms_code(
  p_mobile TEXT,
  p_purpose TEXT DEFAULT 'task_payment'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_code TEXT;
  v_last_send_time TIMESTAMPTZ;
  v_expires_at TIMESTAMPTZ;
  v_mock_enabled BOOLEAN := TRUE; -- 测试模式开关
BEGIN
  -- 检查60秒内是否已发送
  SELECT created_at INTO v_last_send_time
  FROM sms_verification_codes
  WHERE mobile = p_mobile
    AND purpose = p_purpose
    AND created_at > NOW() - INTERVAL '60 seconds'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_last_send_time IS NOT NULL THEN
    RAISE EXCEPTION '操作太频繁，请稍后再试';
  END IF;

  -- 生成6位随机验证码
  v_code := LPAD(FLOOR(RANDOM() * 1000000)::TEXT, 6, '0');
  
  -- 设置5分钟后过期
  v_expires_at := NOW() + INTERVAL '5 minutes';

  -- 存储验证码
  INSERT INTO sms_verification_codes (mobile, code, purpose, expires_at)
  VALUES (p_mobile, v_code, p_purpose, v_expires_at);

  -- 测试模式下返回验证码明文
  IF v_mock_enabled THEN
    RETURN json_build_object(
      'success', TRUE,
      'message', '验证码已发送',
      'debug_code', v_code,
      'expires_in', 300
    );
  ELSE
    RETURN json_build_object(
      'success', TRUE,
      'message', '验证码已发送',
      'expires_in', 300
    );
  END IF;
END;
$$;

-- 验证短信验证码函数
CREATE OR REPLACE FUNCTION verify_sms_code(
  p_mobile TEXT,
  p_code TEXT,
  p_purpose TEXT DEFAULT 'task_payment'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_record RECORD;
  v_mock_enabled BOOLEAN := TRUE; -- 测试模式开关
  v_universal_code TEXT := '123456'; -- 万能测试码
BEGIN
  -- 测试模式下，万能码直接通过
  IF v_mock_enabled AND p_code = v_universal_code THEN
    RETURN json_build_object(
      'success', TRUE,
      'message', '验证成功'
    );
  END IF;

  -- 查找最新的未使用验证码
  SELECT * INTO v_record
  FROM sms_verification_codes
  WHERE mobile = p_mobile
    AND purpose = p_purpose
    AND is_used = FALSE
    AND expires_at > NOW()
  ORDER BY created_at DESC
  LIMIT 1;

  -- 验证码不存在或已过期
  IF v_record IS NULL THEN
    RAISE EXCEPTION '验证码已失效，请重新获取';
  END IF;

  -- 验证码错误
  IF v_record.code != p_code THEN
    RAISE EXCEPTION '验证码错误';
  END IF;

  -- 标记为已使用
  UPDATE sms_verification_codes
  SET is_used = TRUE, used_at = NOW()
  WHERE id = v_record.id;

  RETURN json_build_object(
    'success', TRUE,
    'message', '验证成功'
  );
END;
$$;

-- 清理过期验证码的函数（可定期调用）
CREATE OR REPLACE FUNCTION cleanup_expired_sms_codes()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_deleted_count INTEGER;
BEGIN
  DELETE FROM sms_verification_codes
  WHERE expires_at < NOW() - INTERVAL '1 day';
  
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;