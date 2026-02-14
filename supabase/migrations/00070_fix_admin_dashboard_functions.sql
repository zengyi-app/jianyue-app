-- 修复管理员仪表盘RPC函数

-- 1. 修复用户增长趋势函数（解决date列名歧义）
CREATE OR REPLACE FUNCTION get_user_growth_trend(p_days INTEGER DEFAULT 7)
RETURNS TABLE (
  date DATE,
  new_users INTEGER,
  total_users INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE date_series AS (
    SELECT CURRENT_DATE - (p_days - 1) AS series_date
    UNION ALL
    SELECT series_date + 1
    FROM date_series
    WHERE series_date < CURRENT_DATE
  ),
  daily_new_users AS (
    SELECT 
      DATE(created_at) as user_date,
      COUNT(*) as new_users
    FROM profiles
    WHERE created_at >= CURRENT_DATE - p_days
    GROUP BY DATE(created_at)
  )
  SELECT 
    ds.series_date::DATE,
    COALESCE(dnu.new_users, 0)::INTEGER as new_users,
    (
      SELECT COUNT(*)::INTEGER 
      FROM profiles 
      WHERE DATE(created_at) <= ds.series_date
    ) as total_users
  FROM date_series ds
  LEFT JOIN daily_new_users dnu ON ds.series_date = dnu.user_date
  ORDER BY ds.series_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 修复任务趋势函数（解决date列名歧义）
CREATE OR REPLACE FUNCTION get_task_trend(p_days INTEGER DEFAULT 7)
RETURNS TABLE (
  date DATE,
  published_tasks INTEGER,
  completed_tasks INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE date_series AS (
    SELECT CURRENT_DATE - (p_days - 1) AS series_date
    UNION ALL
    SELECT series_date + 1
    FROM date_series
    WHERE series_date < CURRENT_DATE
  ),
  daily_published AS (
    SELECT 
      DATE(created_at) as task_date,
      COUNT(*) as count
    FROM tasks
    WHERE created_at >= CURRENT_DATE - p_days
    GROUP BY DATE(created_at)
  ),
  daily_completed AS (
    SELECT 
      DATE(updated_at) as task_date,
      COUNT(*) as count
    FROM tasks
    WHERE status = 'completed'
      AND updated_at >= CURRENT_DATE - p_days
    GROUP BY DATE(updated_at)
  )
  SELECT 
    ds.series_date::DATE,
    COALESCE(dp.count, 0)::INTEGER as published_tasks,
    COALESCE(dc.count, 0)::INTEGER as completed_tasks
  FROM date_series ds
  LEFT JOIN daily_published dp ON ds.series_date = dp.task_date
  LEFT JOIN daily_completed dc ON ds.series_date = dc.task_date
  ORDER BY ds.series_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 修复高质量创作者函数（credit_score改为credit_points）
CREATE OR REPLACE FUNCTION get_top_creators(
  p_metric TEXT DEFAULT 'credit_points',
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
      p.credit_points,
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
    GROUP BY p.id, p.nickname, p.avatar_url, p.credit_points
    HAVING COUNT(DISTINCT t.id) FILTER (WHERE t.status = 'completed') > 0
  )
  SELECT 
    cs.id,
    cs.nickname,
    cs.avatar_url,
    cs.credit_points,
    cs.completed_count::INTEGER,
    cs.completion_rate,
    cs.avg_rating,
    cs.total_earnings
  FROM creator_stats cs
  ORDER BY 
    CASE 
      WHEN p_metric = 'credit_points' THEN cs.credit_points
      WHEN p_metric = 'completion_rate' THEN cs.completion_rate
      WHEN p_metric = 'average_rating' THEN cs.avg_rating
      ELSE cs.credit_points
    END DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_user_growth_trend IS '获取用户增长趋势（已修复date列名歧义）';
COMMENT ON FUNCTION get_task_trend IS '获取任务趋势（已修复date列名歧义）';
COMMENT ON FUNCTION get_top_creators IS '获取高质量创作者列表（已修复credit_score字段名）';