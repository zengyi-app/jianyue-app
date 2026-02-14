-- 确保管理员对 task_chats 有全权
DROP POLICY IF EXISTS "管理员拥有全权" ON task_chats;
CREATE POLICY "管理员拥有全权" ON task_chats
FOR ALL
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);