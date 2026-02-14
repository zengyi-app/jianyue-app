
-- 修复 notifications 表的 RLS 策略
-- 将 uid() 改为 auth.uid()

-- 删除旧策略
DROP POLICY IF EXISTS "用户可以更新自己的通知" ON notifications;
DROP POLICY IF EXISTS "用户可以删除自己的通知" ON notifications;

-- 重新创建正确的策略
CREATE POLICY "用户可以更新自己的通知"
ON notifications FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "用户可以删除自己的通知"
ON notifications FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
