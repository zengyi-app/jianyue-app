-- 修复 admin_operation_logs 表的外键引用

-- 1. 删除旧的外键约束
ALTER TABLE admin_operation_logs 
DROP CONSTRAINT IF EXISTS admin_operation_logs_admin_id_fkey;

-- 2. 添加新的外键约束，引用 platform_admins 表
ALTER TABLE admin_operation_logs 
ADD CONSTRAINT admin_operation_logs_admin_id_fkey 
FOREIGN KEY (admin_id) REFERENCES platform_admins(id) ON DELETE CASCADE;

-- 3. 同样修复 disputes 表的外键
ALTER TABLE disputes 
DROP CONSTRAINT IF EXISTS disputes_assigned_to_fkey;

ALTER TABLE disputes 
ADD CONSTRAINT disputes_assigned_to_fkey 
FOREIGN KEY (assigned_to) REFERENCES platform_admins(id) ON DELETE SET NULL;

ALTER TABLE disputes 
DROP CONSTRAINT IF EXISTS disputes_resolved_by_fkey;

ALTER TABLE disputes 
ADD CONSTRAINT disputes_resolved_by_fkey 
FOREIGN KEY (resolved_by) REFERENCES platform_admins(id) ON DELETE SET NULL;

-- 4. 修复 user_restrictions 表的外键
ALTER TABLE user_restrictions 
DROP CONSTRAINT IF EXISTS user_restrictions_created_by_fkey;

ALTER TABLE user_restrictions 
ADD CONSTRAINT user_restrictions_created_by_fkey 
FOREIGN KEY (created_by) REFERENCES platform_admins(id) ON DELETE CASCADE;

ALTER TABLE user_restrictions 
DROP CONSTRAINT IF EXISTS user_restrictions_revoked_by_fkey;

ALTER TABLE user_restrictions 
ADD CONSTRAINT user_restrictions_revoked_by_fkey 
FOREIGN KEY (revoked_by) REFERENCES platform_admins(id) ON DELETE SET NULL;

-- 5. 修复 content_reviews 表的外键
ALTER TABLE content_reviews 
DROP CONSTRAINT IF EXISTS content_reviews_reviewed_by_fkey;

ALTER TABLE content_reviews 
ADD CONSTRAINT content_reviews_reviewed_by_fkey 
FOREIGN KEY (reviewed_by) REFERENCES platform_admins(id) ON DELETE SET NULL;

-- 6. 修复 user_reports 表的外键
ALTER TABLE user_reports 
DROP CONSTRAINT IF EXISTS user_reports_handled_by_fkey;

ALTER TABLE user_reports 
ADD CONSTRAINT user_reports_handled_by_fkey 
FOREIGN KEY (handled_by) REFERENCES platform_admins(id) ON DELETE SET NULL;

-- 添加注释
COMMENT ON CONSTRAINT admin_operation_logs_admin_id_fkey ON admin_operation_logs IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT disputes_assigned_to_fkey ON disputes IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT disputes_resolved_by_fkey ON disputes IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT user_restrictions_created_by_fkey ON user_restrictions IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT user_restrictions_revoked_by_fkey ON user_restrictions IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT content_reviews_reviewed_by_fkey ON content_reviews IS '引用 platform_admins 表';
COMMENT ON CONSTRAINT user_reports_handled_by_fkey ON user_reports IS '引用 platform_admins 表';