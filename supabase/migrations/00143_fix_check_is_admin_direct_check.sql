-- 修复 check_is_admin 函数，直接检查 platform_admins 表
-- 不再依赖 profiles 表

DROP FUNCTION IF EXISTS check_is_admin(UUID);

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
    v_caller_id := uid();
  END IF;

  -- 如果没有调用者 ID，返回 false
  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- 直接检查管理员 ID 是否在 platform_admins 表中
  RETURN EXISTS (
    SELECT 1 FROM platform_admins 
    WHERE id = v_caller_id
    AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION check_is_admin IS '检查是否是管理员（直接检查 platform_admins 表，不依赖 profiles 表）';