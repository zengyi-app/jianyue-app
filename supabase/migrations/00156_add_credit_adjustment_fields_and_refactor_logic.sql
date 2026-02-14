-- 1. 为 credit_scores 表添加调整分数字段
ALTER TABLE credit_scores 
ADD COLUMN IF NOT EXISTS creator_adjustment INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS publisher_adjustment INTEGER DEFAULT 0;

-- 添加注释说明
COMMENT ON COLUMN credit_scores.creator_score IS '系统自动计算的创作者基础信用分（0-100）';
COMMENT ON COLUMN credit_scores.publisher_score IS '系统自动计算的发布者基础信用分（0-100）';
COMMENT ON COLUMN credit_scores.creator_adjustment IS '管理员手动调整的创作者信用分（可正可负）';
COMMENT ON COLUMN credit_scores.publisher_adjustment IS '管理员手动调整的发布者信用分（可正可负）';

-- 2. 重写 adjust_user_credit 函数
DROP FUNCTION IF EXISTS public.adjust_user_credit(uuid, uuid, numeric, text, text);

CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment integer, -- 直接的整数调整，如 +10 或 -10
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_adjustment INTEGER;
  v_new_adjustment INTEGER;
  v_system_score INTEGER;
  v_old_final_score INTEGER;
  v_new_final_score INTEGER;
BEGIN
  -- 权限检查
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 确保用户有 credit_scores 记录
  INSERT INTO credit_scores (user_id, creator_score, publisher_score, creator_adjustment, publisher_adjustment, updated_at)
  VALUES (p_user_id, 80, 80, 0, 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  -- 获取当前数据
  SELECT 
    CASE WHEN p_rating_type = 'publisher' THEN publisher_score ELSE creator_score END,
    CASE WHEN p_rating_type = 'publisher' THEN publisher_adjustment ELSE creator_adjustment END
  INTO v_system_score, v_current_adjustment
  FROM credit_scores
  WHERE user_id = p_user_id;

  -- 计算新的调整分数（累加）
  v_new_adjustment := v_current_adjustment + p_adjustment;
  
  -- 计算最终分数（用于日志展示）
  v_old_final_score := v_system_score + v_current_adjustment;
  v_new_final_score := v_system_score + v_new_adjustment;

  -- 更新调整分数
  IF p_rating_type = 'publisher' THEN
    UPDATE credit_scores 
    SET publisher_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  ELSE
    UPDATE credit_scores 
    SET creator_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  END IF;

  -- 记录操作日志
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
      'adjustment', p_adjustment,
      'system_score', v_system_score,
      'old_adjustment', v_current_adjustment,
      'new_adjustment', v_new_adjustment,
      'old_final_score', v_old_final_score,
      'new_final_score', v_new_final_score,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$$;

-- 3. 修改 get_users_list 函数，返回最终分数
CREATE OR REPLACE FUNCTION public.get_users_list(
    p_admin_id uuid, 
    p_search text DEFAULT NULL::text, 
    p_role text DEFAULT NULL::text, 
    p_min_credit numeric DEFAULT NULL::numeric, 
    p_max_credit numeric DEFAULT NULL::numeric, 
    p_has_restrictions boolean DEFAULT NULL::boolean, 
    p_limit integer DEFAULT 20, 
    p_offset integer DEFAULT 0
)
 RETURNS TABLE(
    id uuid, phone text, nickname text, avatar_url text, role text, 
    creator_rating numeric, publisher_rating numeric, 
    creator_total_tasks integer, publisher_total_tasks integer, 
    creator_completion_rate numeric, publisher_completion_rate numeric, 
    created_at timestamp with time zone, updated_at timestamp with time zone, 
    has_active_restrictions boolean, total_disputes integer
 )
 LANGUAGE plpgsql
 SECURITY DEFINER
 AS $function$
 BEGIN
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;

   RETURN QUERY
   SELECT 
     p.id, p.phone, p.nickname, p.avatar_url, p.role::TEXT,
     -- 最终分数 = 系统分数 + 调整分数，然后转换为5分制
     COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC / 20.0, 4.0) as creator_rating,
     COALESCE((cs.publisher_score + cs.publisher_adjustment)::NUMERIC / 20.0, 4.0) as publisher_rating,
     p.creator_total_tasks, p.publisher_total_tasks,
     p.creator_completion_rate, p.publisher_completion_rate,
     p.created_at, p.updated_at,
     EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())) as has_active_restrictions,
     (SELECT COUNT(*)::INTEGER FROM disputes d WHERE d.publisher_id = p.id OR d.creator_id = p.id) as total_disputes
   FROM profiles p
   LEFT JOIN credit_scores cs ON p.id = cs.user_id
   WHERE 
     (p_search IS NULL OR p.id::TEXT ILIKE '%' || p_search || '%' OR p.nickname ILIKE '%' || p_search || '%' OR p.phone ILIKE '%' || p_search || '%')
     AND (p_role IS NULL OR p.role::TEXT = p_role)
     AND (p_min_credit IS NULL OR COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC / 20.0, 4.0) >= p_min_credit)
     AND (p_max_credit IS NULL OR COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC / 20.0, 4.0) <= p_max_credit)
     AND (p_has_restrictions IS NULL OR p_has_restrictions = EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())))
   ORDER BY p.created_at DESC
   LIMIT p_limit
   OFFSET p_offset;
 END;
 $function$;

-- 4. 修改 get_user_detail 函数
CREATE OR REPLACE FUNCTION public.get_user_detail(p_user_id uuid, p_admin_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 AS $function$
 DECLARE
   v_result JSONB;
 BEGIN
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;

   SELECT jsonb_build_object(
     'profile', (
       SELECT jsonb_build_object(
         'id', p.id, 'phone', p.phone, 'nickname', p.nickname, 'avatar_url', p.avatar_url, 'bio', p.bio, 'role', p.role,
         'creator_rating', COALESCE((SELECT (creator_score + creator_adjustment)::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 4.0),
         'publisher_rating', COALESCE((SELECT (publisher_score + publisher_adjustment)::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 4.0),
         'creator_total_tasks', p.creator_total_tasks, 'publisher_total_tasks', p.publisher_total_tasks,
         'creator_completion_rate', p.creator_completion_rate, 'publisher_completion_rate', p.publisher_completion_rate,
         'creator_ontime_rate', p.creator_ontime_rate, 'current_tasks_count', p.current_tasks_count,
         'created_at', p.created_at, 'updated_at', p.updated_at
       ) FROM profiles p WHERE p.id = p_user_id
     ),
     'financial', jsonb_build_object(
       'balance', COALESCE((SELECT balance FROM virtual_accounts WHERE user_id = p_user_id), 0),
       'frozen_amount', COALESCE((SELECT frozen_amount FROM virtual_accounts WHERE user_id = p_user_id), 0)
     ),
     'as_publisher', jsonb_build_object(
       'total_published', (SELECT COUNT(*) FROM tasks WHERE publisher_id = p_user_id)
     ),
     'as_creator', jsonb_build_object(
       'total_applied', (SELECT COUNT(*) FROM task_applications WHERE creator_id = p_user_id)
     )
   ) INTO v_result;
   RETURN v_result;
 END;
 $function$;