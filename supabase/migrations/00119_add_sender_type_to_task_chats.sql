
-- 为 task_chats 表添加 sender_type 字段，区分用户和管理员消息
-- 这是实现三方实时聊天的关键数据模型扩展

-- 1. 创建 sender_type 枚举类型
DO $$ BEGIN
  CREATE TYPE chat_sender_type AS ENUM ('user', 'admin');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. 添加 sender_type 字段到 task_chats 表
ALTER TABLE task_chats
ADD COLUMN IF NOT EXISTS sender_type chat_sender_type DEFAULT 'user' NOT NULL;

-- 3. 为现有数据设置 sender_type
-- 如果 sender 是平台管理员，设置为 'admin'，否则为 'user'
UPDATE task_chats
SET sender_type = CASE
  WHEN EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = task_chats.sender_id
      AND profiles.is_platform_admin = true
  ) THEN 'admin'::chat_sender_type
  ELSE 'user'::chat_sender_type
END
WHERE sender_type IS NULL;

-- 4. 创建索引，优化查询性能
CREATE INDEX IF NOT EXISTS idx_task_chats_sender_type ON task_chats(sender_type);

-- 5. 启用 task_chats 表的 Realtime 功能
-- 这样任何 INSERT/UPDATE/DELETE 操作都会实时推送给订阅者
ALTER PUBLICATION supabase_realtime ADD TABLE task_chats;

COMMENT ON COLUMN task_chats.sender_type IS '消息发送者类型：user=普通用户, admin=平台管理员';
