-- 修复通知表的 RLS 策略，允许任何已认证用户创建通知

-- 删除旧的 INSERT 策略
DROP POLICY IF EXISTS "允许插入通知" ON notifications;

-- 创建新的 INSERT 策略：允许已认证用户为任何用户创建通知
CREATE POLICY "允许已认证用户插入通知"
ON notifications
FOR INSERT
TO authenticated
WITH CHECK (true);

-- 确保 SELECT 策略正确：用户只能查看自己的通知
DROP POLICY IF EXISTS "用户可以查看自己的通知" ON notifications;
CREATE POLICY "用户可以查看自己的通知"
ON notifications
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- 确保 UPDATE 策略正确：用户只能更新自己的通知
DROP POLICY IF EXISTS "用户可以更新自己的通知" ON notifications;
CREATE POLICY "用户可以更新自己的通知"
ON notifications
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 添加 DELETE 策略：用户可以删除自己的通知
DROP POLICY IF EXISTS "用户可以删除自己的通知" ON notifications;
CREATE POLICY "用户可以删除自己的通知"
ON notifications
FOR DELETE
TO authenticated
USING (auth.uid() = user_id);