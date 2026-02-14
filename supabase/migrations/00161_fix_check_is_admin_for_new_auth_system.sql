-- 修复 check_is_admin 函数，使其与新的管理员认证系统兼容
CREATE OR REPLACE FUNCTION public.check_is_admin(p_admin_id uuid DEFAULT NULL::uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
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

  -- 检查 user_id 是否在 admin_users 表中（新的管理员认证系统）
  RETURN EXISTS (
    SELECT 1 FROM admin_users 
    WHERE user_id = v_caller_id  -- 关键修改：使用 user_id 而不是 id
    AND is_active = true
  );
END;
$function$;

-- 添加注释
COMMENT ON FUNCTION check_is_admin IS '检查用户是否为管理员（兼容新的双Token认证系统）';
