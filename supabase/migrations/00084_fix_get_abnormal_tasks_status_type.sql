-- 修复 get_abnormal_tasks 函数的状态类型转换问题

DROP FUNCTION IF EXISTS get_abnormal_tasks(INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION get_abnormal_tasks(
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  status TEXT,
  publisher_name TEXT,
  creator_name TEXT,
  deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  abnormal_reason TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.title,
    t.status::text,  -- 转换枚举为text
    p1.nickname as publisher_name,
    p2.nickname as creator_name,
    t.deadline,
    t.created_at,
    CASE 
      WHEN t.status::text IN ('in_progress', 'submitted') AND t.deadline < NOW() 
        THEN '任务已超时'
      WHEN t.status::text = 'published' AND t.created_at < NOW() - INTERVAL '7 days' 
        THEN '发布超过7天无人接取'
      WHEN t.status::text = 'in_progress' AND t.updated_at < NOW() - INTERVAL '3 days'
        THEN '进行中超过3天无更新'
      ELSE '其他异常'
    END as abnormal_reason
  FROM tasks t
  LEFT JOIN profiles p1 ON t.publisher_id = p1.id
  LEFT JOIN profiles p2 ON t.selected_creator_id = p2.id
  WHERE 
    (t.status::text IN ('in_progress', 'submitted') AND t.deadline < NOW()) OR
    (t.status::text = 'published' AND t.created_at < NOW() - INTERVAL '7 days') OR
    (t.status::text = 'in_progress' AND t.updated_at < NOW() - INTERVAL '3 days')
  ORDER BY t.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_abnormal_tasks IS '获取异常任务列表（修复状态类型转换）';