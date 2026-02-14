CREATE OR REPLACE FUNCTION public.admin_send_task_chat_message(p_admin_id uuid, p_task_id uuid, p_message text, p_receiver_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_admin RECORD;
  v_task RECORD;
  v_chat_id UUID;
BEGIN
  -- 绕过 RLS 检查
  SET LOCAL row_security = off;

  -- 1. 验证管理员身份 (使用新的 admin_users 表)
  SELECT * INTO v_admin
  FROM admin_users
  WHERE user_id = p_admin_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '无效的管理员ID或您没有管理员权限';
  END IF;

  -- 2. 验证任务存在
  SELECT * INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  -- 3. 如果没有指定接收者，默认发送给发布者
  IF p_receiver_id IS NULL THEN
    p_receiver_id := v_task.publisher_id;
  END IF;

  -- 4. 插入聊天消息
  INSERT INTO task_chats (
    task_id,
    sender_id,
    receiver_id,
    message,
    message_type,
    sender_type
  ) VALUES (
    p_task_id,
    p_admin_id,
    p_receiver_id,
    p_message,
    'text',
    'admin'
  )
  RETURNING id INTO v_chat_id;

  -- 5. 发送通知给接收者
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
      'sender_id', p_admin_id
    )
  );

  -- 6. 如果任务有创作者，也发送通知给创作者（不一定要插入重复消息，只需要通知即可，因为管理员消息通常应该在仲裁频道可见）
  -- 但由于目前的 1V1 设计，我们需要确保双方都能看到消息
  IF v_task.selected_creator_id IS NOT NULL AND v_task.selected_creator_id != p_receiver_id THEN
    -- 插入第二条消息给创作者，确保创作者也能在 1V1 窗口看到管理员发言
    INSERT INTO task_chats (
      task_id,
      sender_id,
      receiver_id,
      message,
      message_type,
      sender_type
    ) VALUES (
      p_task_id,
      p_admin_id,
      v_task.selected_creator_id,
      p_message,
      'text',
      'admin'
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
        'sender_id', p_admin_id
      )
    );
  END IF;

  RETURN v_chat_id;
END;
$function$;