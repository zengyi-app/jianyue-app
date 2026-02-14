-- 修复 get_user_detail 函数的财务信息返回 null 的问题
-- 即使用户没有虚拟账户记录，也应该返回默认值（全部为 0）

DROP FUNCTION IF EXISTS get_user_detail(UUID);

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
    
    -- 财务数据（修复：即使没有虚拟账户记录也返回默认值）
    'financial', jsonb_build_object(
      'balance', COALESCE((SELECT balance FROM virtual_accounts WHERE user_id = p_user_id), 0),
      'frozen_amount', COALESCE((SELECT frozen_amount FROM virtual_accounts WHERE user_id = p_user_id), 0),
      'total_income', COALESCE((
        SELECT SUM(sl.final_amount) 
        FROM settlement_logs sl 
        WHERE sl.recipient_id = p_user_id
      ), 0),
      'total_expense', COALESCE((
        SELECT SUM(po.amount) 
        FROM payment_orders po 
        WHERE po.payer_id = p_user_id AND po.order_type = 'task_payment'
      ), 0)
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
        'avg_earning', COALESCE((
          SELECT AVG(sl.final_amount) 
          FROM settlement_logs sl 
          WHERE sl.recipient_id = p_user_id
        ), 0),
        'total_earned', COALESCE((
          SELECT SUM(sl.final_amount) 
          FROM settlement_logs sl 
          WHERE sl.recipient_id = p_user_id
        ), 0)
      )
      FROM task_applications ta
      LEFT JOIN tasks t ON ta.task_id = t.id AND t.selected_creator_id = p_user_id
      WHERE ta.creator_id = p_user_id
    ),
    
    -- 活跃限制
    'active_restrictions', (
      SELECT jsonb_agg(restriction_data)
      FROM (
        SELECT jsonb_build_object(
          'id', ur.id,
          'restriction_type', ur.restriction_type,
          'reason', ur.reason,
          'duration_hours', ur.duration_hours,
          'expires_at', ur.expires_at,
          'created_by', ur.created_by,
          'created_at', ur.created_at
        ) as restriction_data
        FROM user_restrictions ur
        WHERE ur.user_id = p_user_id 
          AND ur.is_active = true
          AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
      ) restrictions
    ),
    
    -- 纠纷记录
    'disputes', (
      SELECT jsonb_agg(dispute_data)
      FROM (
        SELECT jsonb_build_object(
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
        ) as dispute_data
        FROM disputes d
        WHERE d.publisher_id = p_user_id OR d.creator_id = p_user_id
        ORDER BY d.created_at DESC
        LIMIT 10
      ) disputes_list
    ),
    
    -- 最近评价（使用ratings表）
    'recent_reviews', (
      SELECT jsonb_agg(review_data)
      FROM (
        SELECT jsonb_build_object(
          'id', r.id,
          'task_id', r.task_id,
          'rating', r.rating,
          'comment', r.comment,
          'role', CASE 
            WHEN r.rater_id = p_user_id THEN 'given'
            ELSE 'received'
          END,
          'created_at', r.created_at
        ) as review_data
        FROM ratings r
        WHERE r.rater_id = p_user_id OR r.ratee_id = p_user_id
        ORDER BY r.created_at DESC
        LIMIT 10
      ) reviews_list
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_user_detail IS '获取用户详情（修复财务信息返回null的问题）';