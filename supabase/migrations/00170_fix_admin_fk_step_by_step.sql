-- 分步骤修复管理员外键约束

-- 步骤1：先删除所有旧的外键约束
ALTER TABLE user_warnings
  DROP CONSTRAINT IF EXISTS user_warnings_created_by_fkey;

ALTER TABLE user_restrictions
  DROP CONSTRAINT IF EXISTS user_restrictions_created_by_fkey;

ALTER TABLE user_restrictions
  DROP CONSTRAINT IF EXISTS user_restrictions_revoked_by_fkey;

-- 步骤2：更新数据，将旧的管理员ID替换为当前管理员ID
DO $$
DECLARE
  v_current_admin_id uuid;
BEGIN
  -- 获取当前管理员ID
  SELECT user_id INTO v_current_admin_id
  FROM admin_users
  LIMIT 1;

  -- 更新 user_warnings 表
  IF v_current_admin_id IS NOT NULL THEN
    UPDATE user_warnings
    SET created_by = v_current_admin_id
    WHERE created_by IS NOT NULL;
  ELSE
    UPDATE user_warnings
    SET created_by = NULL
    WHERE created_by IS NOT NULL;
  END IF;

  -- 更新 user_restrictions 表
  IF v_current_admin_id IS NOT NULL THEN
    UPDATE user_restrictions
    SET created_by = v_current_admin_id
    WHERE created_by IS NOT NULL;

    UPDATE user_restrictions
    SET revoked_by = v_current_admin_id
    WHERE revoked_by IS NOT NULL;
  ELSE
    UPDATE user_restrictions
    SET created_by = NULL
    WHERE created_by IS NOT NULL;

    UPDATE user_restrictions
    SET revoked_by = NULL
    WHERE revoked_by IS NOT NULL;
  END IF;
END $$;

-- 步骤3：添加新的外键约束，引用 admin_users 表
ALTER TABLE user_warnings
  ADD CONSTRAINT user_warnings_created_by_fkey
  FOREIGN KEY (created_by)
  REFERENCES admin_users(user_id)
  ON DELETE SET NULL;

ALTER TABLE user_restrictions
  ADD CONSTRAINT user_restrictions_created_by_fkey
  FOREIGN KEY (created_by)
  REFERENCES admin_users(user_id)
  ON DELETE SET NULL;

ALTER TABLE user_restrictions
  ADD CONSTRAINT user_restrictions_revoked_by_fkey
  FOREIGN KEY (revoked_by)
  REFERENCES admin_users(user_id)
  ON DELETE SET NULL;