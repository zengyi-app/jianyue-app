
-- 修复 get_disputes_list 函数的返回字段名
-- 将 dispute_id 改为 id，以匹配前端 TypeScript 接口

DROP FUNCTION IF EXISTS get_disputes_list(TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION get_disputes_list(
  p_status TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE(
  id UUID,                    -- 修复：dispute_id → id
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
  created_at TIMESTAMP WITH TIME ZONE,
  assigned_to UUID,
  assigned_to_name TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    d.id,                     -- 修复：直接返回 d.id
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

-- 添加函数注释
COMMENT ON FUNCTION get_disputes_list(TEXT, TEXT, INTEGER, INTEGER) IS '获取纠纷列表，支持按状态和优先级筛选（已修复字段名：dispute_id → id）';
