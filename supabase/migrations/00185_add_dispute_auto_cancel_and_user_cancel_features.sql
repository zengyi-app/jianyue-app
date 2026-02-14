-- 1. 添加 cancelled_reason 字段到 disputes 表
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS cancelled_reason TEXT;
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS cancelled_by TEXT; -- 'system', 'user', 'admin'
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

-- 2. 创建自动撤销仲裁的触发器函数
CREATE OR REPLACE FUNCTION auto_cancel_pending_disputes()
RETURNS TRIGGER AS $$
BEGIN
  -- 当任务状态变更为 'completed' 或 'arbitration_completed' 时
  IF NEW.status IN ('completed', 'arbitration_completed') AND OLD.status != NEW.status THEN
    -- 自动撤销该任务所有待处理的仲裁
    UPDATE disputes
    SET 
      status = 'cancelled',
      cancelled_reason = '任务已自行完成，仲裁自动失效',
      cancelled_by = 'system',
      cancelled_at = NOW(),
      updated_at = NOW()
    WHERE 
      task_id = NEW.id 
      AND status IN ('pending', 'in_communication', 'awaiting_decision');
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. 创建触发器
DROP TRIGGER IF EXISTS trigger_auto_cancel_disputes ON tasks;
CREATE TRIGGER trigger_auto_cancel_disputes
  AFTER UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION auto_cancel_pending_disputes();

-- 4. 创建用户主动撤销仲裁的函数
CREATE OR REPLACE FUNCTION cancel_dispute_by_user(
  p_dispute_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_dispute RECORD;
  v_task RECORD;
BEGIN
  -- 获取纠纷信息
  SELECT * INTO v_dispute FROM disputes WHERE id = p_dispute_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '纠纷不存在';
  END IF;
  
  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = v_dispute.task_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '任务不存在';
  END IF;
  
  -- 验证用户是否为发起方
  IF (v_dispute.initiator_role = 'publisher' AND v_dispute.publisher_id != p_user_id) OR
     (v_dispute.initiator_role = 'creator' AND v_dispute.creator_id != p_user_id) THEN
    RAISE EXCEPTION '只有仲裁发起方可以撤销申请';
  END IF;
  
  -- 验证仲裁状态
  IF v_dispute.status NOT IN ('pending', 'in_communication', 'awaiting_decision') THEN
    RAISE EXCEPTION '该仲裁已处理完成，无法撤销';
  END IF;
  
  -- 验证任务状态
  IF v_task.status NOT IN ('disputed', 'in_progress', 'submitted') THEN
    RAISE EXCEPTION '任务状态已变更，无法撤销仲裁';
  END IF;
  
  -- 更新纠纷状态
  UPDATE disputes
  SET 
    status = 'cancelled',
    cancelled_reason = '用户主动撤销仲裁申请',
    cancelled_by = 'user',
    cancelled_at = NOW(),
    updated_at = NOW()
  WHERE id = p_dispute_id;
  
  -- 恢复任务状态（如果任务当前是 disputed 状态）
  IF v_task.status = 'disputed' THEN
    UPDATE tasks
    SET 
      status = CASE 
        WHEN work_submitted_at IS NOT NULL THEN 'submitted'::task_status
        ELSE 'in_progress'::task_status
      END,
      updated_at = NOW()
    WHERE id = v_dispute.task_id;
  END IF;
  
  -- 发送通知给对方
  DECLARE
    v_target_user_id UUID;
    v_initiator_name TEXT;
  BEGIN
    IF v_dispute.initiator_role = 'publisher' THEN
      v_target_user_id := v_dispute.creator_id;
      v_initiator_name := '发布者';
    ELSE
      v_target_user_id := v_dispute.publisher_id;
      v_initiator_name := '创作者';
    END IF;
    
    INSERT INTO notifications (user_id, type, title, content, related_id)
    VALUES (
      v_target_user_id,
      'task_update',
      '仲裁已撤销',
      format('%s已撤销仲裁申请，任务恢复正常流程。', v_initiator_name),
      v_dispute.task_id
    );
  END;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 创建管理员标记无效的函数
CREATE OR REPLACE FUNCTION mark_dispute_invalid_by_admin(
  p_dispute_id UUID,
  p_admin_id UUID,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_dispute RECORD;
BEGIN
  -- 验证管理员身份
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = p_admin_id) THEN
    RAISE EXCEPTION '无效的管理员ID';
  END IF;
  
  -- 获取纠纷信息
  SELECT * INTO v_dispute FROM disputes WHERE id = p_dispute_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '纠纷不存在';
  END IF;
  
  -- 验证仲裁状态
  IF v_dispute.status NOT IN ('pending', 'in_communication', 'awaiting_decision') THEN
    RAISE EXCEPTION '该仲裁已处理完成，无法标记为无效';
  END IF;
  
  -- 更新纠纷状态
  UPDATE disputes
  SET 
    status = 'cancelled',
    cancelled_reason = p_reason,
    cancelled_by = 'admin',
    cancelled_at = NOW(),
    resolved_by = p_admin_id,
    updated_at = NOW()
  WHERE id = p_dispute_id;
  
  -- 记录管理员操作日志
  INSERT INTO admin_operation_logs (admin_id, operation_type, target_type, target_id, operation_details)
  VALUES (
    p_admin_id,
    'mark_dispute_invalid',
    'dispute',
    p_dispute_id,
    jsonb_build_object(
      'reason', p_reason,
      'task_id', v_dispute.task_id
    )
  );
  
  -- 发送通知给双方
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES 
    (v_dispute.publisher_id, 'task_update', '仲裁已关闭', format('平台已将该仲裁标记为无效。原因：%s', p_reason), v_dispute.task_id),
    (v_dispute.creator_id, 'task_update', '仲裁已关闭', format('平台已将该仲裁标记为无效。原因：%s', p_reason), v_dispute.task_id);
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;