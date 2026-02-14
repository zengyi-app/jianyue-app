-- 添加消息类型和媒体URL字段到 task_chats 表
ALTER TABLE task_chats 
ADD COLUMN message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'video')),
ADD COLUMN media_url text;

-- 修改 message 字段为可空（因为图片/视频消息可能没有文本）
ALTER TABLE task_chats 
ALTER COLUMN message DROP NOT NULL;

-- 添加约束：如果是 text 类型，message 不能为空；如果是 image/video 类型，media_url 不能为空
ALTER TABLE task_chats 
ADD CONSTRAINT check_message_content CHECK (
  (message_type = 'text' AND message IS NOT NULL) OR
  (message_type IN ('image', 'video') AND media_url IS NOT NULL)
);

COMMENT ON COLUMN task_chats.message_type IS '消息类型：text-文本，image-图片，video-视频';
COMMENT ON COLUMN task_chats.media_url IS '媒体文件URL（图片或视频）';