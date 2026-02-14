
-- 修复 task_chats 表的 RLS 策略，允许管理员查看所有聊天记录
-- 问题：RLS 策略检查 platform_admins.id = uid()，但管理员登录后的 uid() 是 profiles 表的 ID
-- 解决：通过手机号匹配管理员

-- 1. 删除旧的 SELECT 策略
DROP POLICY IF EXISTS "参与者和管理员可以查看聊天" ON task_chats;

-- 2. 创建新的 SELECT 策略，通过手机号匹配管理员
CREATE POLICY "参与者和管理员可以查看聊天"
ON task_chats
FOR SELECT
TO authenticated
USING (
  -- 用户是发送者或接收者
  sender_id = auth.uid() 
  OR receiver_id = auth.uid()
  -- 或者用户是平台管理员（通过手机号匹配）
  OR EXISTS (
    SELECT 1
    FROM profiles p
    INNER JOIN platform_admins pa ON p.phone = pa.mobile
    WHERE p.id = auth.uid()
      AND pa.is_active = true
  )
);

-- 3. 删除旧的 INSERT 策略
DROP POLICY IF EXISTS "参与者和管理员可以发送消息" ON task_chats;

-- 4. 创建新的 INSERT 策略，通过手机号匹配管理员
CREATE POLICY "参与者和管理员可以发送消息"
ON task_chats
FOR INSERT
TO authenticated
WITH CHECK (
  -- 用户是发送者
  sender_id = auth.uid()
  -- 或者用户是平台管理员（通过手机号匹配）
  OR EXISTS (
    SELECT 1
    FROM profiles p
    INNER JOIN platform_admins pa ON p.phone = pa.mobile
    WHERE p.id = auth.uid()
      AND pa.is_active = true
  )
);

COMMENT ON POLICY "参与者和管理员可以查看聊天" ON task_chats IS '允许任务参与者和平台管理员查看聊天记录，管理员通过手机号匹配';
COMMENT ON POLICY "参与者和管理员可以发送消息" ON task_chats IS '允许任务参与者和平台管理员发送消息，管理员通过手机号匹配';
