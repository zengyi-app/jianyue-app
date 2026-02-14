CREATE OR REPLACE FUNCTION get_users_list(p_admin_id uuid, p_search text DEFAULT NULL::text, p_role text DEFAULT NULL::text, p_min_credit numeric DEFAULT NULL::numeric, p_max_credit numeric DEFAULT NULL::numeric, p_has_restrictions boolean DEFAULT NULL::boolean, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, phone text, nickname text, avatar_url text, role text, creator_rating numeric, publisher_rating numeric, creator_total_tasks integer, publisher_total_tasks integer, creator_completion_rate numeric, publisher_completion_rate numeric, created_at timestamptz, updated_at timestamptz, has_active_restrictions boolean, total_disputes integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
 BEGIN
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;

   RETURN QUERY
   SELECT 
     p.id, p.phone, p.nickname, p.avatar_url, p.role::TEXT,
     -- 直接返回信用分 (100分制)
     COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC, 80.0) as creator_rating,
     COALESCE((cs.publisher_score + cs.publisher_adjustment)::NUMERIC, 80.0) as publisher_rating,
     COALESCE(cs.total_tasks_completed, 0) as creator_total_tasks, 
     COALESCE(cs.total_tasks_published, 0) as publisher_total_tasks,
     COALESCE(cs.creator_completion_rate::NUMERIC, 0) as creator_completion_rate, 
     COALESCE(cs.publisher_completion_rate::NUMERIC, 0) as publisher_completion_rate,
     p.created_at, p.updated_at,
     EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())) as has_active_restrictions,
     (SELECT COUNT(*)::INTEGER FROM disputes d WHERE d.publisher_id = p.id OR d.creator_id = p.id) as total_disputes
   FROM profiles p
   LEFT JOIN credit_scores cs ON p.id = cs.user_id
   WHERE 
     (p_search IS NULL OR p.id::TEXT ILIKE '%' || p_search || '%' OR p.nickname ILIKE '%' || p_search || '%' OR p.phone ILIKE '%' || p_search || '%')
     AND (p_role IS NULL OR p.role::TEXT = p_role)
     AND (p_min_credit IS NULL OR COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC, 80.0) >= p_min_credit)
     AND (p_max_credit IS NULL OR COALESCE((cs.creator_score + cs.creator_adjustment)::NUMERIC, 80.0) <= p_max_credit)
     AND (p_has_restrictions IS NULL OR p_has_restrictions = EXISTS(SELECT 1 FROM user_restrictions ur WHERE ur.user_id = p.id AND ur.is_active = true AND (ur.expires_at IS NULL OR ur.expires_at > NOW())))
   ORDER BY p.created_at DESC
   LIMIT p_limit
   OFFSET p_offset;
 END;
 $$;

CREATE OR REPLACE FUNCTION get_user_detail(p_user_id uuid, p_admin_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
         'creator_rating', COALESCE((SELECT creator_score + creator_adjustment FROM credit_scores WHERE user_id = p.id), 80),
         'publisher_rating', COALESCE((SELECT publisher_score + publisher_adjustment FROM credit_scores WHERE user_id = p.id), 80),
         'creator_total_tasks', COALESCE((SELECT total_tasks_completed FROM credit_scores WHERE user_id = p.id), 0),
         'publisher_total_tasks', COALESCE((SELECT total_tasks_published FROM credit_scores WHERE user_id = p.id), 0),
         'creator_completion_rate', COALESCE((SELECT creator_completion_rate FROM credit_scores WHERE user_id = p.id), 0),
         'publisher_completion_rate', COALESCE((SELECT publisher_completion_rate FROM credit_scores WHERE user_id = p.id), 0),
         'creator_ontime_rate', COALESCE((SELECT creator_ontime_rate FROM credit_scores WHERE user_id = p.id), 0),
         'current_tasks_count', p.current_tasks_count,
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
 $$;