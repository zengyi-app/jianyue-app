-- 修复仪表盘函数，使用creator_rating替代credit_score

-- 1. 修复仪表盘统计函数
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
        WHERE creator_rating >= 4.0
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

-- 2. 修复高质量创作者函数
CREATE OR REPLACE FUNCTION get_top_creators(
  p_metric TEXT DEFAULT 'creator_rating',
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
      COALESCE(p.creator_rating, 0) * 20 as credit_score_calc, -- 将5分制转换为100分制
      COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') as completed_count,
      COUNT(DISTINCT t.id) as total_count,
      COALESCE(p.creator_completion_rate, 0) as completion_rate,
      COALESCE(p.creator_rating, 0) as avg_rating,
      COALESCE(SUM(sl.final_amount), 0) as total_earnings
    FROM profiles p
    LEFT JOIN tasks t ON t.creator_id = p.id
    LEFT JOIN settlement_logs sl ON sl.recipient_id = p.id
    WHERE p.creator_total_tasks > 0
    GROUP BY p.id, p.nickname, p.avatar_url, p.creator_rating, p.creator_completion_rate
    HAVING COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') > 0
  )
  SELECT 
    cs.id,
    cs.nickname,
    cs.avatar_url,
    cs.credit_score_calc,
    cs.completed_count::INTEGER,
    cs.completion_rate,
    cs.avg_rating,
    cs.total_earnings
  FROM creator_stats cs
  ORDER BY 
    CASE 
      WHEN p_metric = 'creator_rating' THEN cs.avg_rating
      WHEN p_metric = 'completion_rate' THEN cs.completion_rate
      WHEN p_metric = 'average_rating' THEN cs.avg_rating
      ELSE cs.avg_rating
    END DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_admin_dashboard_stats IS '获取管理员仪表盘统计数据（使用creator_rating）';
COMMENT ON FUNCTION get_top_creators IS '获取高质量创作者列表（使用creator_rating）';