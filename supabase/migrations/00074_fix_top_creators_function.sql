-- 修复高质量创作者函数（使用selected_creator_id）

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
      p.creator_total_tasks as completed_count,
      COALESCE(p.creator_completion_rate, 0) as completion_rate,
      COALESCE(p.creator_rating, 0) as avg_rating,
      COALESCE(SUM(sl.final_amount), 0) as total_earnings
    FROM profiles p
    LEFT JOIN settlement_logs sl ON sl.recipient_id = p.id
    WHERE p.creator_total_tasks > 0
    GROUP BY p.id, p.nickname, p.avatar_url, p.creator_rating, p.creator_completion_rate, p.creator_total_tasks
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

COMMENT ON FUNCTION get_top_creators IS '获取高质量创作者列表（已修复字段名）';