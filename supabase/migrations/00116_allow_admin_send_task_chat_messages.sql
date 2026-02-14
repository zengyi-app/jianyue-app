
-- 允许平台管理员在任务聊天中发送消息
-- 这样管理员可以在仲裁页面参与三方沟通

-- 1. 删除旧的 INSERT 策略
DROP POLICY IF EXISTS "参与者可以发送消息" ON task_chats;

-- 2. 创建新的 INSERT 策略，允许平台管理员发送消息
CREATE POLICY "参与者和管理员可以发送消息" ON task_chats
  FOR INSERT
  TO authenticated
  WITH CHECK (
    -- 普通用户：必须是发送者本人
    sender_id = uid()
    OR
    -- 平台管理员：检查是否在 platform_admins 表中
    EXISTS (
      SELECT 1 FROM platform_admins
      WHERE id = uid() AND is_active = true
    )
  );

-- 3. 更新 SELECT 策略，允许管理员查看所有聊天记录
DROP POLICY IF EXISTS "参与者可以查看聊天" ON task_chats;

CREATE POLICY "参与者和管理员可以查看聊天" ON task_chats
  FOR SELECT
  TO authenticated
  USING (
    -- 普通用户：只能查看自己发送或接收的消息
    sender_id = uid() OR receiver_id = uid()
    OR
    -- 平台管理员：可以查看所有消息
    EXISTS (
      SELECT 1 FROM platform_admins
      WHERE id = uid() AND is_active = true
    )
  );

COMMENT ON POLICY "参与者和管理员可以发送消息" ON task_chats IS '允许任务参与者和平台管理员发送消息';
COMMENT ON POLICY "参与者和管理员可以查看聊天" ON task_chats IS '允许任务参与者查看自己的消息，平台管理员可以查看所有消息';
