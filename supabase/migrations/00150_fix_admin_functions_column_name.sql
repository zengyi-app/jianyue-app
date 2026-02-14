-- 1. 修复 send_user_warning 函数 - 使用正确的字段名
CREATE OR REPLACE FUNCTION public.send_user_warning(
  p_user_id uuid,
  p_admin_id uuid,
  p_reason text,
  p_warning_type text DEFAULT 'general'::text
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  -- 权限检查：传入管理员ID
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 插入警告记录
  INSERT INTO user_warnings (
    user_id,
    warning_type,
    reason,
    created_by
  ) VALUES (
    p_user_id,
    p_warning_type,
    p_reason,
    p_admin_id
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
    'send_warning',
    'user',
    p_user_id,
    jsonb_build_object(
      'warning_type', p_warning_type,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$function$;

-- 2. 修复 adjust_user_credit 函数 - 使用正确的字段名
CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment numeric,
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_rating NUMERIC;
  v_new_rating NUMERIC;
BEGIN
  -- 权限检查：传入管理员ID
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 根据类型获取当前评分
  IF p_rating_type = 'publisher' THEN
    SELECT publisher_rating INTO v_current_rating
    FROM profiles
    WHERE id = p_user_id;
  ELSE
    SELECT creator_rating INTO v_current_rating
    FROM profiles
    WHERE id = p_user_id;
  END IF;

  -- 计算新评分（5分制，不能低于0或高于5）
  v_new_rating := GREATEST(0, LEAST(5, COALESCE(v_current_rating, 0) + p_adjustment));

  -- 更新对应类型的评分
  IF p_rating_type = 'publisher' THEN
    UPDATE profiles
    SET 
      publisher_rating = v_new_rating,
      updated_at = NOW()
    WHERE id = p_user_id;
  ELSE
    UPDATE profiles
    SET 
      creator_rating = v_new_rating,
      updated_at = NOW()
    WHERE id = p_user_id;
  END IF;

  -- 记录操作日志（使用正确的字段名 operation_details）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'adjust_credit',
    'user',
    p_user_id,
    jsonb_build_object(
      'rating_type', p_rating_type,
      'old_rating', v_current_rating,
      'new_rating', v_new_rating,
      'adjustment', p_adjustment,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$function$;
