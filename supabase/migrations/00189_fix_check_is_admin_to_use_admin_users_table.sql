-- 修复 check_is_admin 函数，使用新的 admin_users 表
-- 确保管理员权限检查与新的管理员系统一致

CREATE OR REPLACE FUNCTION check_is_admin(
  p_admin_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_caller_id UUID;
BEGIN
  -- 如果传递了管理员 ID，使用传递的 ID；否则使用 uid()
  IF p_admin_id IS NOT NULL THEN
    v_caller_id := p_admin_id;
  ELSE
    v_caller_id := auth.uid();
  END IF;

  -- 如果没有调用者 ID，返回 false
  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 检查管理员 ID 是否在 admin_users 表的 user_id 列中
  RETURN EXISTS (
    SELECT 1 FROM admin_users 
    WHERE user_id = v_caller_id
    AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION check_is_admin IS '检查是否是管理员（检查 admin_users 表的 user_id 列）';