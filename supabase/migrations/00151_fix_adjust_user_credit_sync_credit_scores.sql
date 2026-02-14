-- 修复 adjust_user_credit 函数，同时更新 profiles 和 credit_scores 表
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
  v_current_score INTEGER;
  v_new_score INTEGER;
BEGIN
  -- 权限检查：传入管理员ID
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 根据类型获取当前评分（profiles 表，0-5分制）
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

  -- 更新 profiles 表中对应类型的评分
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

  -- 同步更新 credit_scores 表（0-100分制）
  -- 转换规则：5分制 * 20 = 100分制
  v_new_score := ROUND(v_new_rating * 20)::INTEGER;
  
  -- 确保 credit_scores 记录存在
  INSERT INTO credit_scores (user_id, creator_score, publisher_score, updated_at)
  VALUES (p_user_id, 80, 80, NOW())
  ON CONFLICT (user_id) DO NOTHING;
  
  -- 更新 credit_scores 表
  IF p_rating_type = 'publisher' THEN
    UPDATE credit_scores
    SET 
      publisher_score = v_new_score,
      updated_at = NOW()
    WHERE user_id = p_user_id;
  ELSE
    UPDATE credit_scores
    SET 
      creator_score = v_new_score,
      updated_at = NOW()
    WHERE user_id = p_user_id;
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
      'old_score', COALESCE(v_current_score, ROUND(v_current_rating * 20)),
      'new_score', v_new_score,
      'adjustment', p_adjustment,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$function$;
