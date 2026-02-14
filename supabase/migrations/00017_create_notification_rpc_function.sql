
-- 创建一个 RPC 函数来创建通知，绕过 RLS
-- 这个函数使用 SECURITY DEFINER，以创建者的权限运行

CREATE OR REPLACE FUNCTION create_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_content TEXT,
  p_related_type TEXT DEFAULT NULL,
  p_related_id UUID DEFAULT NULL,
  p_metadata JSONB DEFAULT NULL
)
RETURNS notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_notification notifications;
BEGIN
  -- 插入通知
  INSERT INTO notifications (
    user_id,
    type,
    title,
    content,
    related_type,
    related_id,
    metadata
  ) VALUES (
    p_user_id,
    p_type,
    p_title,
    p_content,
    p_related_type,
    p_related_id,
    p_metadata
  )
  RETURNING * INTO v_notification;
  
  RETURN v_notification;
END;
$$;

-- 授予执行权限
GRANT EXECUTE ON FUNCTION create_notification TO authenticated;

COMMENT ON FUNCTION create_notification IS '创建通知的 RPC 函数，绕过 RLS 限制';
