-- 创建用户管理相关函数

-- 1. 获取用户列表（支持搜索和筛选）
CREATE OR REPLACE FUNCTION get_users_list(
  p_search TEXT DEFAULT NULL,
  p_role TEXT DEFAULT NULL,
  p_min_credit NUMERIC DEFAULT NULL,
  p_max_credit NUMERIC DEFAULT NULL,
  p_has_restrictions BOOLEAN DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  phone TEXT,
  nickname TEXT,
  avatar_url TEXT,
  role TEXT,
  creator_rating NUMERIC,
  publisher_rating NUMERIC,
  creator_total_tasks INTEGER,
  publisher_total_tasks INTEGER,
  creator_completion_rate NUMERIC,
  publisher_completion_rate NUMERIC,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  has_active_restrictions BOOLEAN,
  total_disputes INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.phone,
    p.nickname,
    p.avatar_url,
    p.role::TEXT,
    p.creator_rating,
    p.publisher_rating,
    p.creator_total_tasks,
    p.publisher_total_tasks,
    p.creator_completion_rate,
    p.publisher_completion_rate,
    p.created_at,
    p.updated_at,
    EXISTS(
      SELECT 1 FROM user_restrictions ur 
      WHERE ur.user_id = p.id 
        AND ur.is_active = true 
        AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    ) as has_active_restrictions,
    (
      SELECT COUNT(*)::INTEGER FROM disputes d 
      WHERE d.publisher_id = p.id OR d.creator_id = p.id
    ) as total_disputes
  FROM profiles p
  WHERE 
    (p_search IS NULL OR 
     p.id::TEXT ILIKE '%' || p_search || '%' OR
     p.nickname ILIKE '%' || p_search || '%' OR
     p.phone ILIKE '%' || p_search || '%')
    AND (p_role IS NULL OR p.role::TEXT = p_role)
    AND (p_min_credit IS NULL OR COALESCE(p.creator_rating, 0) >= p_min_credit)
    AND (p_max_credit IS NULL OR COALESCE(p.creator_rating, 0) <= p_max_credit)
    AND (p_has_restrictions IS NULL OR 
         p_has_restrictions = EXISTS(
           SELECT 1 FROM user_restrictions ur 
           WHERE ur.user_id = p.id 
             AND ur.is_active = true 
             AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
         ))
  ORDER BY p.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 获取用户详情
CREATE OR REPLACE FUNCTION get_user_detail(p_user_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    -- 基本信息
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id,
        'phone', p.phone,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'bio', p.bio,
        'role', p.role,
        'creator_rating', p.creator_rating,
        'publisher_rating', p.publisher_rating,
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
    
    -- 财务数据
    'financial', (
      SELECT jsonb_build_object(
        'balance', COALESCE(va.balance, 0),
        'frozen_amount', COALESCE(va.frozen_amount, 0),
        'total_income', COALESCE(SUM(sl.final_amount) FILTER (WHERE sl.recipient_id = p_user_id), 0),
        'total_expense', COALESCE(SUM(po.amount) FILTER (WHERE po.user_id = p_user_id AND po.type = 'task_payment'), 0)
      )
      FROM virtual_accounts va
      LEFT JOIN settlement_logs sl ON sl.recipient_id = p_user_id
      LEFT JOIN payment_orders po ON po.user_id = p_user_id
      WHERE va.user_id = p_user_id
      GROUP BY va.balance, va.frozen_amount
    ),
    
    -- 作为发布者的数据
    'as_publisher', (
      SELECT jsonb_build_object(
        'total_published', COUNT(*),
        'completed', COUNT(*) FILTER (WHERE status = 'completed'),
        'cancelled', COUNT(*) FILTER (WHERE status = 'cancelled'),
        'in_progress', COUNT(*) FILTER (WHERE status IN ('published', 'in_progress', 'submitted')),
        'avg_budget', COALESCE(AVG(budget), 0),
        'total_spent', COALESCE(SUM(budget) FILTER (WHERE status = 'completed'), 0)
      )
      FROM tasks
      WHERE publisher_id = p_user_id
    ),
    
    -- 作为创作者的数据
    'as_creator', (
      SELECT jsonb_build_object(
        'total_applied', COUNT(DISTINCT ta.id),
        'total_accepted', COUNT(DISTINCT t.id) FILTER (WHERE t.selected_creator_id = p_user_id),
        'completed', COUNT(DISTINCT t.id) FILTER (WHERE t.selected_creator_id = p_user_id AND t.status = 'completed'),
        'in_progress', COUNT(DISTINCT t.id) FILTER (WHERE t.selected_creator_id = p_user_id AND t.status IN ('in_progress', 'submitted')),
        'avg_earning', COALESCE(AVG(sl.final_amount), 0),
        'total_earned', COALESCE(SUM(sl.final_amount), 0)
      )
      FROM task_applications ta
      LEFT JOIN tasks t ON ta.task_id = t.id AND t.selected_creator_id = p_user_id
      LEFT JOIN settlement_logs sl ON sl.task_id = t.id AND sl.recipient_id = p_user_id
      WHERE ta.creator_id = p_user_id
    ),
    
    -- 活跃限制
    'active_restrictions', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ur.id,
          'restriction_type', ur.restriction_type,
          'reason', ur.reason,
          'duration_hours', ur.duration_hours,
          'expires_at', ur.expires_at,
          'created_by', ur.created_by,
          'created_at', ur.created_at
        )
      )
      FROM user_restrictions ur
      WHERE ur.user_id = p_user_id 
        AND ur.is_active = true
        AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    ),
    
    -- 纠纷记录
    'disputes', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'task_id', d.task_id,
          'dispute_type', d.dispute_type,
          'amount', d.amount,
          'status', d.status,
          'role', CASE 
            WHEN d.publisher_id = p_user_id THEN 'publisher'
            WHEN d.creator_id = p_user_id THEN 'creator'
            ELSE 'unknown'
          END,
          'created_at', d.created_at,
          'resolved_at', d.resolved_at
        )
      )
      FROM disputes d
      WHERE d.publisher_id = p_user_id OR d.creator_id = p_user_id
      ORDER BY d.created_at DESC
      LIMIT 10
    ),
    
    -- 最近评价
    'recent_reviews', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'task_id', r.task_id,
          'rating', r.rating,
          'comment', r.comment,
          'role', CASE 
            WHEN r.reviewer_id = p_user_id THEN 'given'
            ELSE 'received'
          END,
          'created_at', r.created_at
        )
      )
      FROM reviews r
      WHERE r.reviewer_id = p_user_id OR r.reviewee_id = p_user_id
      ORDER BY r.created_at DESC
      LIMIT 10
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 调整用户信用分
CREATE OR REPLACE FUNCTION adjust_user_credit(
  p_user_id UUID,
  p_admin_id UUID,
  p_adjustment NUMERIC,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_current_rating NUMERIC;
  v_new_rating NUMERIC;
BEGIN
  -- 获取当前评分
  SELECT creator_rating INTO v_current_rating
  FROM profiles
  WHERE id = p_user_id;

  -- 计算新评分（5分制，不能低于0或高于5）
  v_new_rating := GREATEST(0, LEAST(5, COALESCE(v_current_rating, 0) + (p_adjustment / 20)));

  -- 更新评分
  UPDATE profiles
  SET 
    creator_rating = v_new_rating,
    updated_at = NOW()
  WHERE id = p_user_id;

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details,
    ip_address
  ) VALUES (
    p_admin_id,
    'adjust_credit',
    'user',
    p_user_id,
    jsonb_build_object(
      'old_rating', v_current_rating,
      'new_rating', v_new_rating,
      'adjustment', p_adjustment,
      'reason', p_reason
    ),
    NULL
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 发送警告
CREATE OR REPLACE FUNCTION send_user_warning(
  p_user_id UUID,
  p_admin_id UUID,
  p_reason TEXT,
  p_warning_type TEXT DEFAULT 'general'
)
RETURNS BOOLEAN AS $$
BEGIN
  -- 创建通知
  INSERT INTO notifications (
    user_id,
    type,
    title,
    content,
    data
  ) VALUES (
    p_user_id,
    'system_warning',
    '系统警告',
    p_reason,
    jsonb_build_object(
      'warning_type', p_warning_type,
      'admin_id', p_admin_id
    )
  );

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details,
    ip_address
  ) VALUES (
    p_admin_id,
    'send_warning',
    'user',
    p_user_id,
    jsonb_build_object(
      'reason', p_reason,
      'warning_type', p_warning_type
    ),
    NULL
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_users_list IS '获取用户列表（支持搜索和筛选）';
COMMENT ON FUNCTION get_user_detail IS '获取用户详情';
COMMENT ON FUNCTION adjust_user_credit IS '调整用户信用分';
COMMENT ON FUNCTION send_user_warning IS '发送用户警告';