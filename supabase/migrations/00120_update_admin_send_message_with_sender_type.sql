
-- 更新管理员发送消息的 RPC 函数，设置 sender_type 为 'admin'
-- 确保管理员消息能被正确识别和显示

DROP FUNCTION IF EXISTS admin_send_task_chat_message(UUID, UUID, TEXT, UUID);

CREATE OR REPLACE FUNCTION admin_send_task_chat_message(
  p_admin_id UUID,
  p_task_id UUID,
  p_message TEXT,
  p_receiver_id UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_admin RECORD;
  v_task RECORD;
  v_profile_id UUID;
  v_chat_id UUID;
BEGIN
  -- 1. 验证管理员身份
  SELECT * INTO v_admin
  FROM platform_admins
  WHERE id = p_admin_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION '无效的管理员ID或管理员已被禁用';
  END IF;

  -- 2. 查找管理员对应的 profile ID（通过手机号匹配）
  SELECT id INTO v_profile_id
  FROM profiles
  WHERE phone = v_admin.mobile;

  IF NOT FOUND THEN
    RAISE EXCEPTION '管理员没有对应的用户档案，请先创建用户账号';
  END IF;

  -- 3. 验证任务存在
  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  -- 4. 如果没有指定接收者，默认发送给发布者
  IF p_receiver_id IS NULL THEN
    p_receiver_id := v_task.publisher_id;
  END IF;

  -- 5. 插入聊天消息（设置 sender_type 为 'admin'）
  INSERT INTO task_chats (
    task_id,
    sender_id,
    receiver_id,
    message,
    message_type,
    sender_type  -- 关键：标记为管理员消息
  ) VALUES (
    p_task_id,
    v_profile_id,
    p_receiver_id,
    p_message,
    'text',
    'admin'  -- 管理员消息
  )
  RETURNING id INTO v_chat_id;

  -- 6. 发送通知给接收者
  INSERT INTO notifications (
    user_id,
    type,
    title,
    content,
    related_id,
    related_type,
    metadata
  ) VALUES (
    p_receiver_id,
    'task_chat',
    '平台仲裁员发来消息',
    CONCAT('任务《', v_task.title, '》：', LEFT(p_message, 50), CASE WHEN LENGTH(p_message) > 50 THEN '...' ELSE '' END),
    v_chat_id,
    'task_chat',
    jsonb_build_object(
      'task_id', p_task_id,
      'sender_type', 'admin',
      'sender_id', p_admin_id,
      'profile_id', v_profile_id
    )
  );

  -- 7. 如果任务有创作者，也发送给创作者（实现广播）
  IF v_task.selected_creator_id IS NOT NULL AND v_task.selected_creator_id != p_receiver_id THEN
    -- 插入第二条消息给创作者
    INSERT INTO task_chats (
      task_id,
      sender_id,
      receiver_id,
      message,
      message_type,
      sender_type  -- 管理员消息
    ) VALUES (
      p_task_id,
      v_profile_id,
      v_task.selected_creator_id,
      p_message,
      'text',
      'admin'  -- 管理员消息
    );

    -- 发送通知给创作者
    INSERT INTO notifications (
      user_id,
      type,
      title,
      content,
      related_id,
      related_type,
      metadata
    ) VALUES (
      v_task.selected_creator_id,
      'task_chat',
      '平台仲裁员发来消息',
      CONCAT('任务《', v_task.title, '》：', LEFT(p_message, 50), CASE WHEN LENGTH(p_message) > 50 THEN '...' ELSE '' END),
      v_chat_id,
      'task_chat',
      jsonb_build_object(
        'task_id', p_task_id,
        'sender_type', 'admin',
        'sender_id', p_admin_id,
        'profile_id', v_profile_id
      )
    );
  END IF;

  RETURN v_chat_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION admin_send_task_chat_message(UUID, UUID, TEXT, UUID) IS '管理员发送任务聊天消息，自动设置 sender_type 为 admin，触发 Realtime 推送';
