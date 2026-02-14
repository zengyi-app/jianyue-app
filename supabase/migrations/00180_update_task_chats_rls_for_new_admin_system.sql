-- 更新 task_chats 的 RLS 策略，以支持新的管理员系统

-- 1. 删除旧策略
DROP POLICY IF EXISTS "参与者和管理员可以发送消息" ON task_chats;
DROP POLICY IF EXISTS "参与者和管理员可以查看聊天" ON task_chats;

-- 2. 创建新策略：查看聊天
CREATE POLICY "参与者和管理员可以查看聊天" ON task_chats
FOR SELECT
TO authenticated
USING (
  sender_id = auth.uid() OR 
  receiver_id = auth.uid() OR 
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- 3. 创建新策略：发送消息
CREATE POLICY "参与者和管理员可以发送消息" ON task_chats
FOR INSERT
TO authenticated
WITH CHECK (
  sender_id = auth.uid() OR 
  EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid())
);

-- 4. 确保 RLS 已启用
ALTER TABLE task_chats ENABLE ROW LEVEL SECURITY;