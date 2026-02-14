-- 1. 修改 get_user_detail 函数：从 credit_scores 实时计算 5 分制评分
CREATE OR REPLACE FUNCTION public.get_user_detail(p_user_id uuid, p_admin_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB;
BEGIN
  -- 权限检查
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  SELECT jsonb_build_object(
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id,
        'phone', p.phone,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'bio', p.bio,
        'role', p.role,
        -- ✅ 改为从 credit_scores 计算
        'creator_rating', COALESCE((SELECT creator_score::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 0),
        'publisher_rating', COALESCE((SELECT publisher_score::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 0),
        'creator_total_tasks', p.creator_total_tasks,
        'publisher_total_tasks', p.publisher_total_tasks,
        'creator_completion_rate', p.creator_completion_rate,
        'publisher_completion_rate', p.publisher_completion_rate,
        'creator_ontime_rate', p.creator_ontime_rate,
        'current_tasks_count', p.current_tasks_count,
        'created_at', p.created_at,
        'updated_at', p.updated_at
      )
      FROM profiles p
      WHERE p.id = p_user_id
    ),
    'financial', jsonb_build_object(
      'balance', COALESCE((SELECT balance FROM virtual_accounts WHERE user_id = p_user_id), 0),
      'frozen_amount', COALESCE((SELECT frozen_amount FROM virtual_accounts WHERE user_id = p_user_id), 0),
      'total_income', COALESCE((SELECT SUM(actual_amount) FROM payment_orders WHERE payee_id = p_user_id AND order_type = 'task_settlement' AND status = 'completed'), 0),
      'total_expense', COALESCE((SELECT SUM(amount) FROM payment_orders WHERE payer_id = p_user_id AND order_type = 'deposit' AND status = 'completed'), 0)
    ),
    'as_publisher', jsonb_build_object(
      'total_published', COALESCE((SELECT COUNT(*) FROM tasks WHERE publisher_id = p_user_id), 0),
      'completed', COALESCE((SELECT COUNT(*) FROM tasks WHERE publisher_id = p_user_id AND status IN ('completed', 'arbitration_completed')), 0),
      'cancelled', COALESCE((SELECT COUNT(*) FROM tasks WHERE publisher_id = p_user_id AND status = 'cancelled'), 0),
      'in_progress', COALESCE((SELECT COUNT(*) FROM tasks WHERE publisher_id = p_user_id AND status IN ('published', 'in_progress', 'submitted')), 0),
      'avg_budget', COALESCE((SELECT AVG(budget) FROM tasks WHERE publisher_id = p_user_id), 0)
    ),
    'as_creator', jsonb_build_object(
      'total_applied', COALESCE((SELECT COUNT(*) FROM task_applications WHERE creator_id = p_user_id), 0),
      'total_accepted', COALESCE((SELECT COUNT(*) FROM tasks WHERE selected_creator_id = p_user_id), 0),
      'completed', COALESCE((SELECT COUNT(*) FROM tasks WHERE selected_creator_id = p_user_id AND status IN ('completed', 'arbitration_completed')), 0),
      'in_progress', COALESCE((SELECT COUNT(*) FROM tasks WHERE selected_creator_id = p_user_id AND status IN ('in_progress', 'submitted')), 0),
      'avg_earning', COALESCE((SELECT AVG(actual_amount) FROM payment_orders WHERE payee_id = p_user_id AND order_type = 'task_settlement' AND status = 'completed'), 0)
    ),
    'active_restrictions', COALESCE((
      SELECT jsonb_agg(restriction_data) FROM (
        SELECT jsonb_build_object('id', ur.id, 'restriction_type', ur.restriction_type, 'reason', ur.reason, 'duration_hours', ur.duration_hours, 'expires_at', ur.expires_at, 'created_by', ur.created_by, 'created_at', ur.created_at, 'is_active', ur.is_active) as restriction_data FROM user_restrictions ur WHERE ur.user_id = p_user_id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW()) ORDER BY ur.created_at DESC
      ) restrictions
    ), '[]'::jsonb),
    'disputes', jsonb_build_object(
      'total', COALESCE((SELECT COUNT(*) FROM disputes WHERE publisher_id = p_user_id OR creator_id = p_user_id), 0),
      'as_publisher', COALESCE((SELECT COUNT(*) FROM disputes WHERE publisher_id = p_user_id), 0),
      'as_creator', COALESCE((SELECT COUNT(*) FROM disputes WHERE creator_id = p_user_id), 0),
      'resolved', COALESCE((SELECT COUNT(*) FROM disputes WHERE (publisher_id = p_user_id OR creator_id = p_user_id) AND status = 'resolved'), 0)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

-- 2. 修改 get_users_list 函数
CREATE OR REPLACE FUNCTION public.get_users_list(p_admin_id uuid, p_search text DEFAULT NULL::text, p_role text DEFAULT NULL::text, p_min_credit numeric DEFAULT NULL::numeric, p_max_credit numeric DEFAULT NULL::numeric, p_has_restrictions boolean DEFAULT NULL::boolean, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, phone text, nickname text, avatar_url text, role text, creator_rating numeric, publisher_rating numeric, creator_total_tasks integer, publisher_total_tasks integer, creator_completion_rate numeric, publisher_completion_rate numeric, created_at timestamp with time zone, updated_at timestamp with time zone, has_active_restrictions boolean, total_disputes integer)
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  RETURN QUERY
  SELECT 
    p.id,
    p.phone,
    p.nickname,
    p.avatar_url,
    p.role::TEXT,
    -- ✅ 改为从 credit_scores 计算
    COALESCE(cs.creator_score::NUMERIC / 20.0, 0) as creator_rating,
    COALESCE(cs.publisher_score::NUMERIC / 20.0, 0) as publisher_rating,
    p.creator_total_tasks,
    p.publisher_total_tasks,
    p.creator_completion_rate,
    p.publisher_completion_rate,
    p.created_at,
    p.updated_at,
    EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())) as has_active_restrictions,
    (SELECT COUNT(*)::INTEGER FROM disputes d WHERE d.publisher_id = p.id OR d.creator_id = p.id) as total_disputes
  FROM profiles p
  LEFT JOIN credit_scores cs ON p.id = cs.user_id
  WHERE 
    (p_search IS NULL OR p.id::TEXT ILIKE '%' || p_search || '%' OR p.nickname ILIKE '%' || p_search || '%' OR p.phone ILIKE '%' || p_search || '%')
    AND (p_role IS NULL OR p.role::TEXT = p_role)
    AND (p_min_credit IS NULL OR COALESCE(cs.creator_score::NUMERIC / 20.0, 0) >= p_min_credit)
    AND (p_max_credit IS NULL OR COALESCE(cs.creator_score::NUMERIC / 20.0, 0) <= p_max_credit)
    AND (p_has_restrictions IS NULL OR p_has_restrictions = EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())))
  ORDER BY p.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;

-- 3. 修改 adjust_user_credit 函数：不再更新 profiles 表
CREATE OR REPLACE FUNCTION public.adjust_user_credit(p_user_id uuid, p_admin_id uuid, p_adjustment numeric, p_reason text, p_rating_type text DEFAULT 'creator'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_score INTEGER;
  v_new_score INTEGER;
  v_current_rating NUMERIC;
  v_new_rating NUMERIC;
BEGIN
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 获取当前分数
  SELECT 
    CASE WHEN p_rating_type = 'publisher' THEN publisher_score ELSE creator_score END
  INTO v_current_score
  FROM credit_scores
  WHERE user_id = p_user_id;

  -- 如果没有记录，初始化为 80
  IF v_current_score IS NULL THEN
    v_current_score := 80;
    INSERT INTO credit_scores (user_id, creator_score, publisher_score, updated_at)
    VALUES (p_user_id, 80, 80, NOW())
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  -- 计算新分数（调整值是 5 分制的加减，所以要 * 20）
  v_new_score := GREATEST(0, LEAST(100, v_current_score + ROUND(p_adjustment * 20)::INTEGER));
  
  v_current_rating := v_current_score::NUMERIC / 20.0;
  v_new_rating := v_new_score::NUMERIC / 20.0;

  -- 只更新 credit_scores 表
  IF p_rating_type = 'publisher' THEN
    UPDATE credit_scores SET publisher_score = v_new_score, updated_at = NOW() WHERE user_id = p_user_id;
  ELSE
    UPDATE credit_scores SET creator_score = v_new_score, updated_at = NOW() WHERE user_id = p_user_id;
  END IF;

  -- 记录操作日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (p_admin_id, 'adjust_credit', 'user', p_user_id, jsonb_build_object('rating_type', p_rating_type, 'old_rating', v_current_rating, 'new_rating', v_new_rating, 'old_score', v_current_score, 'new_score', v_new_score, 'adjustment', p_adjustment, 'reason', p_reason));

  RETURN TRUE;
END;
$function$;

-- 4. 彻底物理删除 profiles 中的冗余字段
ALTER TABLE public.profiles DROP COLUMN IF EXISTS creator_rating;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS publisher_rating;
