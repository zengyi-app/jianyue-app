-- 修复 admin_operation_logs 表的外键约束

-- 步骤1：删除旧的外键约束
ALTER TABLE admin_operation_logs
  DROP CONSTRAINT IF EXISTS admin_operation_logs_admin_id_fkey;

-- 步骤2：更新数据，将旧的管理员ID替换为当前管理员ID
DO $$
DECLARE
  v_current_admin_id uuid;
BEGIN
  -- 获取当前管理员ID
  SELECT user_id INTO v_current_admin_id
  FROM admin_users
  LIMIT 1;

  -- 更新 admin_operation_logs 表
  IF v_current_admin_id IS NOT NULL THEN
    UPDATE admin_operation_logs
    SET admin_id = v_current_admin_id
    WHERE admin_id IS NOT NULL;
  ELSE
    UPDATE admin_operation_logs
    SET admin_id = NULL
    WHERE admin_id IS NOT NULL;
  END IF;
END $$;

-- 步骤3：添加新的外键约束，引用 admin_users 表
ALTER TABLE admin_operation_logs
  ADD CONSTRAINT admin_operation_logs_admin_id_fkey
  FOREIGN KEY (admin_id)
  REFERENCES admin_users(user_id)
  ON DELETE SET NULL;