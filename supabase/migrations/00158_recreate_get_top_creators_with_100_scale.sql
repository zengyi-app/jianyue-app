-- 删除旧的 get_top_creators 函数
DROP FUNCTION IF EXISTS public.get_top_creators(text, integer);

-- 重新创建，返回100分制的信用分
CREATE OR REPLACE FUNCTION public.get_top_creators(
  p_metric text DEFAULT 'credit_score',
  p_limit integer DEFAULT 10
)
RETURNS TABLE(
  user_id uuid,
  nickname text,
  avatar_url text,
  credit_score integer,  -- 100分制
  completion_rate numeric,
  average_rating numeric,
  total_completed integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 根据不同的指标排序
  IF p_metric = 'completion_rate' THEN
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY cs.creator_completion_rate DESC
    LIMIT p_limit;
  ELSIF p_metric = 'average_rating' THEN
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY cs.creator_rating_rate DESC
    LIMIT p_limit;
  ELSE
    -- 默认按信用分排序
    RETURN QUERY
    SELECT 
      p.id as user_id,
      p.nickname,
      p.avatar_url,
      (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) as credit_score,
      cs.creator_completion_rate as completion_rate,
      cs.creator_rating_rate as average_rating,
      cs.total_tasks_completed as total_completed
    FROM profiles p
    JOIN credit_scores cs ON p.id = cs.user_id
    WHERE cs.total_tasks_taken > 0
    ORDER BY (cs.creator_score + COALESCE(cs.creator_adjustment, 0)) DESC
    LIMIT p_limit;
  END IF;
END;
$$;