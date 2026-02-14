-- 修复 get_user_detail 函数中的字段名错误
-- 将 ta.applicant_id 替换为 ta.creator_id

DROP FUNCTION IF EXISTS get_user_detail(UUID, UUID);

CREATE OR REPLACE FUNCTION get_user_detail(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  -- 权限检查：只有管理员才能调用此函数
  IF NOT check_is_admin(p_admin_id) THEN
    RAISE EXCEPTION '无权限访问：非管理员用户';
  END IF;

  -- 执行查询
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
    
    -- 财务信息（使用独立子查询确保不返回null）
    'financial', jsonb_build_object(
      'balance', COALESCE((
        SELECT balance
        FROM virtual_accounts
        WHERE user_id = p_user_id
      ), 0),
      'frozen_amount', COALESCE((
        SELECT frozen_amount
        FROM virtual_accounts
        WHERE user_id = p_user_id
      ), 0),
      'total_income', COALESCE((
        SELECT SUM(actual_amount)
        FROM payment_orders
        WHERE payee_id = p_user_id
          AND order_type = 'task_settlement'
          AND status = 'completed'
      ), 0),
      'total_expense', COALESCE((
        SELECT SUM(amount)
        FROM payment_orders
        WHERE payer_id = p_user_id
          AND order_type = 'task_payment'
          AND status = 'completed'
      ), 0)
    ),
    
    -- 作为发布者的数据
    'as_publisher', jsonb_build_object(
      'total_published', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE publisher_id = p_user_id
      ), 0),
      'completed', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE publisher_id = p_user_id
          AND status = 'completed'
      ), 0),
      'cancelled', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE publisher_id = p_user_id
          AND status = 'cancelled'
      ), 0),
      'in_progress', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE publisher_id = p_user_id
          AND status IN ('published', 'in_progress', 'submitted')
      ), 0),
      'avg_budget', COALESCE((
        SELECT AVG(budget)
        FROM tasks
        WHERE publisher_id = p_user_id
      ), 0),
      'total_spent', COALESCE((
        SELECT SUM(budget)
        FROM tasks
        WHERE publisher_id = p_user_id
          AND status = 'completed'
      ), 0)
    ),
    
    -- 作为创作者的数据（修复：使用 creator_id 而不是 applicant_id）
    'as_creator', jsonb_build_object(
      'total_applied', COALESCE((
        SELECT COUNT(*)
        FROM task_applications
        WHERE creator_id = p_user_id
      ), 0),
      'total_accepted', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE selected_creator_id = p_user_id
      ), 0),
      'completed', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE selected_creator_id = p_user_id
          AND status = 'completed'
      ), 0),
      'in_progress', COALESCE((
        SELECT COUNT(*)
        FROM tasks
        WHERE selected_creator_id = p_user_id
          AND status IN ('in_progress', 'submitted')
      ), 0),
      'avg_earning', COALESCE((
        SELECT AVG(actual_amount)
        FROM payment_orders
        WHERE payee_id = p_user_id
          AND order_type = 'task_settlement'
          AND status = 'completed'
      ), 0),
      'total_earned', COALESCE((
        SELECT SUM(actual_amount)
        FROM payment_orders
        WHERE payee_id = p_user_id
          AND order_type = 'task_settlement'
          AND status = 'completed'
      ), 0)
    ),
    
    -- 活跃限制
    'active_restrictions', COALESCE((
      SELECT jsonb_agg(restriction_data)
      FROM (
        SELECT jsonb_build_object(
          'id', ur.id,
          'restriction_type', ur.restriction_type,
          'reason', ur.reason,
          'duration_hours', ur.duration_hours,
          'expires_at', ur.expires_at,
          'created_by', ur.created_by,
          'created_at', ur.created_at,
          'is_active', ur.is_active
        ) as restriction_data
        FROM user_restrictions ur
        WHERE ur.user_id = p_user_id
          AND ur.is_active = true
          AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
        ORDER BY ur.created_at DESC
      ) restrictions
    ), '[]'::jsonb),
    
    -- 纠纷记录
    'disputes', jsonb_build_object(
      'total', COALESCE((
        SELECT COUNT(*)
        FROM disputes
        WHERE publisher_id = p_user_id OR creator_id = p_user_id
      ), 0),
      'as_publisher', COALESCE((
        SELECT COUNT(*)
        FROM disputes
        WHERE publisher_id = p_user_id
      ), 0),
      'as_creator', COALESCE((
        SELECT COUNT(*)
        FROM disputes
        WHERE creator_id = p_user_id
      ), 0),
      'resolved', COALESCE((
        SELECT COUNT(*)
        FROM disputes
        WHERE (publisher_id = p_user_id OR creator_id = p_user_id)
          AND status = 'resolved'
      ), 0)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_user_detail IS '获取用户详情（管理员专用，修复字段名错误）';