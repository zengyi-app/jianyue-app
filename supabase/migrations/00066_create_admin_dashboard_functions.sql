-- 管理员仪表盘统计函数

-- 1. 创建初始超级管理员账户
-- 用户名: admin, 密码: admin123 (实际使用时应该修改)
INSERT INTO admin_users (username, password_hash, email, full_name, role)
VALUES ('admin', 'admin123', 'admin@jianyue.com', '超级管理员', 'super_admin')
ON CONFLICT (username) DO NOTHING;

-- 2. 获取仪表盘统计数据函数
CREATE OR REPLACE FUNCTION get_admin_dashboard_stats()
RETURNS JSONB AS $$
DECLARE
  v_stats JSONB;
  v_today_start TIMESTAMPTZ;
BEGIN
  v_today_start := DATE_TRUNC('day', NOW());

  SELECT jsonb_build_object(
    -- 今日数据
    'today', jsonb_build_object(
      'new_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE created_at >= v_today_start
      ),
      'completed_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status = 'completed' 
          AND updated_at >= v_today_start
      ),
      'new_users', (
        SELECT COUNT(*) FROM profiles 
        WHERE created_at >= v_today_start
      ),
      'new_publishers', (
        SELECT COUNT(DISTINCT publisher_id) FROM tasks 
        WHERE created_at >= v_today_start
      ),
      'new_creators', (
        SELECT COUNT(DISTINCT creator_id) FROM task_applications 
        WHERE created_at >= v_today_start
      ),
      'pending_disputes', (
        SELECT COUNT(*) FROM disputes 
        WHERE status IN ('pending', 'in_communication', 'awaiting_decision')
      ),
      'pending_reviews', (
        SELECT COUNT(*) FROM content_reviews 
        WHERE status = 'pending'
      )
    ),
    
    -- 用户统计
    'users', jsonb_build_object(
      'total_users', (SELECT COUNT(*) FROM profiles),
      'high_credit_creators', (
        SELECT COUNT(*) FROM profiles 
        WHERE credit_score >= 80
      )
    ),
    
    -- 任务统计
    'tasks', jsonb_build_object(
      'total_tasks', (SELECT COUNT(*) FROM tasks),
      'active_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status IN ('open', 'in_progress')
      ),
      'completed_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status = 'completed'
      )
    ),
    
    -- 财务统计
    'finance', jsonb_build_object(
      'total_transaction_amount', (
        SELECT COALESCE(SUM(amount), 0) FROM payment_orders 
        WHERE status = 'completed'
      ),
      'platform_commission', (
        SELECT COALESCE(SUM(commission_amount), 0) FROM settlement_logs
      )
    )
  ) INTO v_stats;

  RETURN v_stats;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 获取用户增长趋势函数
CREATE OR REPLACE FUNCTION get_user_growth_trend(p_days INTEGER DEFAULT 7)
RETURNS TABLE (
  date DATE,
  new_users INTEGER,
  total_users INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE date_series AS (
    SELECT CURRENT_DATE - (p_days - 1) AS date
    UNION ALL
    SELECT date + 1
    FROM date_series
    WHERE date < CURRENT_DATE
  ),
  daily_new_users AS (
    SELECT 
      DATE(created_at) as date,
      COUNT(*) as new_users
    FROM profiles
    WHERE created_at >= CURRENT_DATE - p_days
    GROUP BY DATE(created_at)
  )
  SELECT 
    ds.date,
    COALESCE(dnu.new_users, 0)::INTEGER as new_users,
    (
      SELECT COUNT(*)::INTEGER 
      FROM profiles 
      WHERE DATE(created_at) <= ds.date
    ) as total_users
  FROM date_series ds
  LEFT JOIN daily_new_users dnu ON ds.date = dnu.date
  ORDER BY ds.date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 获取任务趋势函数
CREATE OR REPLACE FUNCTION get_task_trend(p_days INTEGER DEFAULT 7)
RETURNS TABLE (
  date DATE,
  published_tasks INTEGER,
  completed_tasks INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE date_series AS (
    SELECT CURRENT_DATE - (p_days - 1) AS date
    UNION ALL
    SELECT date + 1
    FROM date_series
    WHERE date < CURRENT_DATE
  ),
  daily_published AS (
    SELECT 
      DATE(created_at) as date,
      COUNT(*) as count
    FROM tasks
    WHERE created_at >= CURRENT_DATE - p_days
    GROUP BY DATE(created_at)
  ),
  daily_completed AS (
    SELECT 
      DATE(updated_at) as date,
      COUNT(*) as count
    FROM tasks
    WHERE status = 'completed'
      AND updated_at >= CURRENT_DATE - p_days
    GROUP BY DATE(updated_at)
  )
  SELECT 
    ds.date,
    COALESCE(dp.count, 0)::INTEGER as published_tasks,
    COALESCE(dc.count, 0)::INTEGER as completed_tasks
  FROM date_series ds
  LEFT JOIN daily_published dp ON ds.date = dp.date
  LEFT JOIN daily_completed dc ON ds.date = dc.date
  ORDER BY ds.date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 获取高质量创作者列表函数
CREATE OR REPLACE FUNCTION get_top_creators(
  p_metric TEXT DEFAULT 'credit_score',
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  user_id UUID,
  nickname TEXT,
  avatar_url TEXT,
  credit_score NUMERIC,
  completed_tasks INTEGER,
  completion_rate NUMERIC,
  average_rating NUMERIC,
  total_earnings NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  WITH creator_stats AS (
    SELECT 
      p.id,
      p.nickname,
      p.avatar_url,
      p.credit_score,
      COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') as completed_count,
      COUNT(DISTINCT t.id) as total_count,
      ROUND(
        COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed')::NUMERIC / 
        NULLIF(COUNT(DISTINCT t.id), 0) * 100,
        2
      ) as completion_rate,
      COALESCE(AVG(r.rating), 0) as avg_rating,
      COALESCE(SUM(sl.final_amount), 0) as total_earnings
    FROM profiles p
    LEFT JOIN tasks t ON t.creator_id = p.id
    LEFT JOIN reviews r ON r.reviewee_id = p.id AND r.reviewer_role = 'publisher'
    LEFT JOIN settlement_logs sl ON sl.recipient_id = p.id
    GROUP BY p.id, p.nickname, p.avatar_url, p.credit_score
    HAVING COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') > 0
  )
  SELECT 
    cs.id,
    cs.nickname,
    cs.avatar_url,
    cs.credit_score,
    cs.completed_count::INTEGER,
    cs.completion_rate,
    cs.avg_rating,
    cs.total_earnings
  FROM creator_stats cs
  ORDER BY 
    CASE 
      WHEN p_metric = 'credit_score' THEN cs.credit_score
      WHEN p_metric = 'completion_rate' THEN cs.completion_rate
      WHEN p_metric = 'average_rating' THEN cs.avg_rating
      ELSE cs.credit_score
    END DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 获取纠纷列表函数
CREATE OR REPLACE FUNCTION get_disputes_list(
  p_status TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  dispute_id UUID,
  task_id UUID,
  task_title TEXT,
  publisher_id UUID,
  publisher_name TEXT,
  creator_id UUID,
  creator_name TEXT,
  dispute_type TEXT,
  amount NUMERIC,
  status TEXT,
  priority TEXT,
  created_at TIMESTAMPTZ,
  assigned_to UUID,
  assigned_to_name TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    d.id,
    d.task_id,
    t.title,
    d.publisher_id,
    p1.nickname,
    d.creator_id,
    p2.nickname,
    d.dispute_type,
    d.amount,
    d.status,
    d.priority,
    d.created_at,
    d.assigned_to,
    au.full_name
  FROM disputes d
  LEFT JOIN tasks t ON d.task_id = t.id
  LEFT JOIN profiles p1 ON d.publisher_id = p1.id
  LEFT JOIN profiles p2 ON d.creator_id = p2.id
  LEFT JOIN admin_users au ON d.assigned_to = au.id
  WHERE (p_status IS NULL OR d.status = p_status)
    AND (p_priority IS NULL OR d.priority = p_priority)
  ORDER BY 
    CASE d.priority
      WHEN 'urgent' THEN 1
      WHEN 'high' THEN 2
      WHEN 'normal' THEN 3
      WHEN 'low' THEN 4
    END,
    d.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. 获取纠纷详情函数
CREATE OR REPLACE FUNCTION get_dispute_detail(p_dispute_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'dispute', (
      SELECT jsonb_build_object(
        'id', d.id,
        'task_id', d.task_id,
        'dispute_type', d.dispute_type,
        'amount', d.amount,
        'status', d.status,
        'priority', d.priority,
        'publisher_claim', d.publisher_claim,
        'creator_response', d.creator_response,
        'evidence_urls', d.evidence_urls,
        'decision', d.decision,
        'decision_reason', d.decision_reason,
        'refund_amount', d.refund_amount,
        'payout_amount', d.payout_amount,
        'created_at', d.created_at,
        'resolved_at', d.resolved_at
      )
      FROM disputes d
      WHERE d.id = p_dispute_id
    ),
    'task', (
      SELECT jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'description', t.description,
        'budget', t.budget,
        'deadline', t.deadline,
        'requirements', t.requirements,
        'reference_videos', t.reference_videos
      )
      FROM disputes d
      JOIN tasks t ON d.task_id = t.id
      WHERE d.id = p_dispute_id
    ),
    'publisher', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'credit_score', p.credit_score,
        'total_published', (SELECT COUNT(*) FROM tasks WHERE publisher_id = p.id),
        'completion_rate', (
          SELECT ROUND(
            COUNT(*) FILTER (WHERE status = 'completed')::NUMERIC / 
            NULLIF(COUNT(*), 0) * 100,
            2
          )
          FROM tasks WHERE publisher_id = p.id
        )
      )
      FROM disputes d
      JOIN profiles p ON d.publisher_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'creator', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'credit_score', p.credit_score,
        'total_completed', (SELECT COUNT(*) FROM tasks WHERE creator_id = p.id AND status = 'completed'),
        'completion_rate', (
          SELECT ROUND(
            COUNT(*) FILTER (WHERE status = 'completed')::NUMERIC / 
            NULLIF(COUNT(*), 0) * 100,
            2
          )
          FROM tasks WHERE creator_id = p.id
        )
      )
      FROM disputes d
      JOIN profiles p ON d.creator_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'messages', (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', dm.id,
          'sender_type', dm.sender_type,
          'message', dm.message,
          'attachments', dm.attachments,
          'is_internal', dm.is_internal,
          'created_at', dm.created_at
        )
        ORDER BY dm.created_at
      )
      FROM dispute_messages dm
      WHERE dm.dispute_id = p_dispute_id
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_admin_dashboard_stats IS '获取管理员仪表盘统计数据';
COMMENT ON FUNCTION get_user_growth_trend IS '获取用户增长趋势';
COMMENT ON FUNCTION get_task_trend IS '获取任务趋势';
COMMENT ON FUNCTION get_top_creators IS '获取高质量创作者列表';
COMMENT ON FUNCTION get_disputes_list IS '获取纠纷列表';
COMMENT ON FUNCTION get_dispute_detail IS '获取纠纷详情';