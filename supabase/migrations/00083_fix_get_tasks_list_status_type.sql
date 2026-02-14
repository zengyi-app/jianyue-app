-- 修复 get_tasks_list 函数的状态类型转换问题

DROP FUNCTION IF EXISTS get_tasks_list(TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION get_tasks_list(
  p_status TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  budget NUMERIC,
  status TEXT,
  payment_status TEXT,
  publisher_id UUID,
  publisher_name TEXT,
  publisher_phone TEXT,
  selected_creator_id UUID,
  creator_name TEXT,
  creator_phone TEXT,
  applicants_count INTEGER,
  deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  is_abnormal BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.title,
    t.description,
    t.budget,
    t.status::text,  -- 转换枚举为text
    t.payment_status,
    t.publisher_id,
    p1.nickname as publisher_name,
    p1.phone as publisher_phone,
    t.selected_creator_id,
    p2.nickname as creator_name,
    p2.phone as creator_phone,
    (SELECT COUNT(*)::INTEGER FROM task_applications ta WHERE ta.task_id = t.id) as applicants_count,
    t.deadline,
    t.created_at,
    t.updated_at,
    -- 判断是否异常：超时未完成、长期停滞
    CASE 
      WHEN t.status::text IN ('in_progress', 'submitted') AND t.deadline < NOW() THEN true
      WHEN t.status::text = 'published' AND t.created_at < NOW() - INTERVAL '7 days' THEN true
      ELSE false
    END as is_abnormal
  FROM tasks t
  LEFT JOIN profiles p1 ON t.publisher_id = p1.id
  LEFT JOIN profiles p2 ON t.selected_creator_id = p2.id
  WHERE 
    (p_status IS NULL OR t.status::text = p_status)
    AND (p_search IS NULL OR 
         t.title ILIKE '%' || p_search || '%' OR 
         t.description ILIKE '%' || p_search || '%' OR
         p1.nickname ILIKE '%' || p_search || '%' OR
         p1.phone ILIKE '%' || p_search || '%' OR
         p2.nickname ILIKE '%' || p_search || '%' OR
         p2.phone ILIKE '%' || p_search || '%')
    AND (p_start_date IS NULL OR t.created_at >= p_start_date)
    AND (p_end_date IS NULL OR t.created_at <= p_end_date)
  ORDER BY t.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_tasks_list IS '获取任务列表（修复状态类型转换）';