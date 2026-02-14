-- 修复 restrict_user 函数的权限检查
CREATE OR REPLACE FUNCTION public.restrict_user(
  p_user_id uuid,
  p_admin_id uuid,
  p_restriction_type text,
  p_reason text,
  p_duration_hours integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_expires_at TIMESTAMPTZ;
BEGIN
  -- 权限检查：传入管理员ID
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 计算过期时间
  IF p_duration_hours IS NOT NULL THEN
    v_expires_at := NOW() + (p_duration_hours || ' hours')::INTERVAL;
  END IF;

  -- 插入限制记录
  INSERT INTO user_restrictions (
    user_id,
    restriction_type,
    reason,
    created_by,
    expires_at,
    is_active
  ) VALUES (
    p_user_id,
    p_restriction_type,
    p_reason,
    p_admin_id,
    v_expires_at,
    TRUE
  );

  -- 记录操作日志（使用正确的字段名 operation_details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'restrict_user',
    'user',
    p_user_id,
    jsonb_build_object(
      'restriction_type', p_restriction_type,
      'reason', p_reason,
      'duration_hours', p_duration_hours,
      'expires_at', v_expires_at
    )
  );

  RETURN TRUE;
END;
$$;