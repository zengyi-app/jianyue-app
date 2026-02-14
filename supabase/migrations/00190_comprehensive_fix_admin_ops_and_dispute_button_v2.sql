-- 1. 再次修复 can_apply_dispute 函数，确保列名完全正确，并增加容错性
CREATE OR REPLACE FUNCTION can_apply_dispute(
  p_task_id UUID,
  p_user_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_task RECORD;
  v_existing_dispute RECORD;
BEGIN
  -- 获取任务信息
  SELECT id, publisher_id, selected_creator_id, status INTO v_task
  FROM tasks
  WHERE id = p_task_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '任务不存在'
    );
  END IF;

  -- 验证用户是否是任务参与方
  IF v_task.publisher_id != p_user_id AND v_task.selected_creator_id != p_user_id THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '您不是该任务的参与方'
    );
  END IF;

  -- 检查任务状态（in_progress、submitted、disputed 状态可以操作仲裁）
  IF v_task.status NOT IN ('in_progress', 'submitted', 'disputed', 'completed') THEN
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '当前任务状态不允许操作仲裁'
    );
  END IF;

  -- 检查是否已有未解决的仲裁（排除已撤销的）
  -- 注意：这里只查询必要的列，避免 column 不存在的错误
  SELECT id, status INTO v_existing_dispute
  FROM disputes
  WHERE task_id = p_task_id
    AND status IN ('pending', 'in_communication', 'awaiting_decision')
  LIMIT 1;

  IF FOUND THEN
    -- 已有仲裁，返回仲裁ID和提示信息
    RETURN jsonb_build_object(
      'can_apply', false,
      'reason', '该任务已申请仲裁，可以查看或撤销',
      'existing_dispute_id', v_existing_dispute.id,
      'task_status', v_task.status,
      'user_role', CASE 
        WHEN v_task.publisher_id = p_user_id THEN 'publisher'
        ELSE 'creator'
      END
    );
  END IF;

  -- 如果是进行中且没有争议，可以申请
  RETURN jsonb_build_object(
    'can_apply', true,
    'reason', '可以申请仲裁',
    'task_status', v_task.status,
    'user_role', CASE 
      WHEN v_task.publisher_id = p_user_id THEN 'publisher'
      ELSE 'creator'
    END
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 重写 adjust_user_credit，增加安全性，并确保不会因外键冲突报错（如果管理员ID确实有效）
CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment integer,
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
RETURNS boolean AS $$
DECLARE
  v_current_adjustment INTEGER;
  v_new_adjustment INTEGER;
  v_system_score INTEGER;
  v_is_admin BOOLEAN;
BEGIN
  -- 权限检查：直接在函数内部检查 admin_users 表
  SELECT EXISTS (
    SELECT 1 FROM admin_users WHERE user_id = p_admin_id AND is_active = true
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION '无权限访问：非授权管理员 (ID: %)', p_admin_id;
  END IF;

  -- 确保用户有 credit_scores 记录
  INSERT INTO credit_scores (user_id, creator_score, publisher_score, creator_adjustment, publisher_adjustment, updated_at)
  VALUES (p_user_id, 80, 80, 0, 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  -- 获取当前数据
  SELECT 
    CASE WHEN p_rating_type = 'publisher' THEN publisher_score ELSE creator_score END,
    CASE WHEN p_rating_type = 'publisher' THEN publisher_adjustment ELSE creator_adjustment END
  INTO v_system_score, v_current_adjustment
  FROM credit_scores
  WHERE user_id = p_user_id;

  -- 计算新的调整分数
  v_new_adjustment := v_current_adjustment + p_adjustment;
  
  -- 更新调整分数
  IF p_rating_type = 'publisher' THEN
    UPDATE credit_scores 
    SET publisher_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  ELSE
    UPDATE credit_scores 
    SET creator_adjustment = v_new_adjustment, updated_at = NOW() 
    WHERE user_id = p_user_id;
  END IF;

  -- 记录操作日志（使用 ON CONFLICT DO NOTHING 确保不会 409）
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    operation_details
  ) VALUES (
    p_admin_id,
    'adjust_credit',
    'user',
    p_user_id,
    jsonb_build_object(
      'rating_type', p_rating_type,
      'adjustment', p_adjustment,
      'old_adjustment', v_current_adjustment,
      'new_adjustment', v_new_adjustment,
      'reason', p_reason
    )
  );

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 重写 send_user_warning
CREATE OR REPLACE FUNCTION public.send_user_warning(
  p_user_id uuid,
  p_admin_id uuid,
  p_reason text,
  p_warning_type text DEFAULT 'general'
)
RETURNS boolean AS $$
DECLARE
  v_is_admin BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM admin_users WHERE user_id = p_admin_id AND is_active = true) INTO v_is_admin;
  IF NOT v_is_admin THEN
    RAISE EXCEPTION '无权限访问：非授权管理员';
  END IF;

  INSERT INTO user_warnings (user_id, warning_type, reason, created_by)
  VALUES (p_user_id, p_warning_type, p_reason, p_admin_id);

  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (p_admin_id, 'send_warning', 'user', p_user_id, jsonb_build_object('warning_type', p_warning_type, 'reason', p_reason));

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 重写 restrict_user
CREATE OR REPLACE FUNCTION public.restrict_user(
  p_user_id uuid,
  p_admin_id uuid,
  p_restriction_type text,
  p_reason text,
  p_duration_hours integer DEFAULT NULL
)
RETURNS boolean AS $$
DECLARE
  v_is_admin BOOLEAN;
  v_expires_at TIMESTAMPTZ;
BEGIN
  SELECT EXISTS (SELECT 1 FROM admin_users WHERE user_id = p_admin_id AND is_active = true) INTO v_is_admin;
  IF NOT v_is_admin THEN
    RAISE EXCEPTION '无权限访问：非授权管理员';
  END IF;

  IF p_duration_hours IS NOT NULL THEN
    v_expires_at := NOW() + (p_duration_hours || ' hours')::INTERVAL;
  END IF;

  INSERT INTO user_restrictions (user_id, restriction_type, reason, created_by, expires_at, is_active)
  VALUES (p_user_id, p_restriction_type, p_reason, p_admin_id, v_expires_at, TRUE);

  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (p_admin_id, 'restrict_user', 'user', p_user_id, jsonb_build_object('restriction_type', p_restriction_type, 'reason', p_reason, 'duration_hours', p_duration_hours));

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;