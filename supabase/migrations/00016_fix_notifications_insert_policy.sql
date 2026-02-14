
-- 删除现有的 INSERT 策略
DROP POLICY IF EXISTS "允许已认证用户插入通知" ON notifications;

-- 重新创建 INSERT 策略，使用更明确的语法
-- 允许所有已认证用户为任何用户创建通知
CREATE POLICY "允许已认证用户插入通知"
ON notifications
FOR INSERT
TO authenticated
WITH CHECK (true);

-- 验证策略
COMMENT ON POLICY "允许已认证用户插入通知" ON notifications IS '允许所有已认证用户为任何用户创建通知';
