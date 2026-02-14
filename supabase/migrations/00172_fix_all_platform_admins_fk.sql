-- 修复所有引用 platform_admins 的外键约束

-- 获取当前管理员ID并更新所有相关表
DO $$
DECLARE
  v_current_admin_id uuid;
BEGIN
  -- 获取当前管理员ID
  SELECT user_id INTO v_current_admin_id
  FROM admin_users
  LIMIT 1;

  -- 1. 修复 content_reviews 表
  ALTER TABLE content_reviews
    DROP CONSTRAINT IF EXISTS content_reviews_reviewed_by_fkey;

  IF v_current_admin_id IS NOT NULL THEN
    UPDATE content_reviews
    SET reviewed_by = v_current_admin_id
    WHERE reviewed_by IS NOT NULL;
  ELSE
    UPDATE content_reviews
    SET reviewed_by = NULL
    WHERE reviewed_by IS NOT NULL;
  END IF;

  ALTER TABLE content_reviews
    ADD CONSTRAINT content_reviews_reviewed_by_fkey
    FOREIGN KEY (reviewed_by)
    REFERENCES admin_users(user_id)
    ON DELETE SET NULL;

  -- 2. 修复 disputes 表
  ALTER TABLE disputes
    DROP CONSTRAINT IF EXISTS disputes_assigned_to_fkey;

  ALTER TABLE disputes
    DROP CONSTRAINT IF EXISTS disputes_resolved_by_fkey;

  IF v_current_admin_id IS NOT NULL THEN
    UPDATE disputes
    SET assigned_to = v_current_admin_id
    WHERE assigned_to IS NOT NULL;

    UPDATE disputes
    SET resolved_by = v_current_admin_id
    WHERE resolved_by IS NOT NULL;
  ELSE
    UPDATE disputes
    SET assigned_to = NULL
    WHERE assigned_to IS NOT NULL;

    UPDATE disputes
    SET resolved_by = NULL
    WHERE resolved_by IS NOT NULL;
  END IF;

  ALTER TABLE disputes
    ADD CONSTRAINT disputes_assigned_to_fkey
    FOREIGN KEY (assigned_to)
    REFERENCES admin_users(user_id)
    ON DELETE SET NULL;

  ALTER TABLE disputes
    ADD CONSTRAINT disputes_resolved_by_fkey
    FOREIGN KEY (resolved_by)
    REFERENCES admin_users(user_id)
    ON DELETE SET NULL;

  -- 3. 修复 payment_orders 表
  ALTER TABLE payment_orders
    DROP CONSTRAINT IF EXISTS payment_orders_reviewed_by_fkey;

  IF v_current_admin_id IS NOT NULL THEN
    UPDATE payment_orders
    SET reviewed_by = v_current_admin_id
    WHERE reviewed_by IS NOT NULL;
  ELSE
    UPDATE payment_orders
    SET reviewed_by = NULL
    WHERE reviewed_by IS NOT NULL;
  END IF;

  ALTER TABLE payment_orders
    ADD CONSTRAINT payment_orders_reviewed_by_fkey
    FOREIGN KEY (reviewed_by)
    REFERENCES admin_users(user_id)
    ON DELETE SET NULL;

  -- 4. 修复 user_reports 表
  ALTER TABLE user_reports
    DROP CONSTRAINT IF EXISTS user_reports_handled_by_fkey;

  IF v_current_admin_id IS NOT NULL THEN
    UPDATE user_reports
    SET handled_by = v_current_admin_id
    WHERE handled_by IS NOT NULL;
  ELSE
    UPDATE user_reports
    SET handled_by = NULL
    WHERE handled_by IS NOT NULL;
  END IF;

  ALTER TABLE user_reports
    ADD CONSTRAINT user_reports_handled_by_fkey
    FOREIGN KEY (handled_by)
    REFERENCES admin_users(user_id)
    ON DELETE SET NULL;

END $$;