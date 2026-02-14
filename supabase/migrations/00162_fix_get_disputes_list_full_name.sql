-- 修复 get_disputes_list 函数，移除不存在的 full_name 字段
CREATE OR REPLACE FUNCTION public.get_disputes_list(
  p_status text DEFAULT NULL::text, 
  p_priority text DEFAULT NULL::text, 
  p_limit integer DEFAULT 50, 
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid, 
  task_id uuid, 
  task_title text, 
  publisher_id uuid, 
  publisher_name text, 
  creator_id uuid, 
  creator_name text, 
  dispute_type text, 
  amount numeric, 
  status text, 
  priority text, 
  created_at timestamp with time zone, 
  assigned_to uuid, 
  assigned_to_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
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
    p3.nickname  -- 修复：从 profiles 表获取管理员昵称
  FROM disputes d
  LEFT JOIN tasks t ON d.task_id = t.id
  LEFT JOIN profiles p1 ON d.publisher_id = p1.id
  LEFT JOIN profiles p2 ON d.creator_id = p2.id
  LEFT JOIN admin_users au ON d.assigned_to = au.user_id  -- 修复：使用 user_id 关联
  LEFT JOIN profiles p3 ON au.user_id = p3.id  -- 修复：通过 admin_users 关联到 profiles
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
$function$;