-- 修复 cancel_dispute_by_user 函数语法错误并优化逻辑
CREATE OR REPLACE FUNCTION cancel_dispute_by_user(
  p_dispute_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_dispute RECORD;
  v_task RECORD;
  v_target_user_id UUID;
  v_initiator_name TEXT;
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
  
  -- 验证用户是否为参与方且有权撤销
  -- 只有发起方可以撤销申请
  IF (v_dispute.initiator_role = 'publisher' AND v_dispute.publisher_id != p_user_id) OR
     (v_dispute.initiator_role = 'creator' AND v_dispute.creator_id != p_user_id) THEN
    RAISE EXCEPTION '只有仲裁发起方可以撤销申请';
  END IF;
  
  -- 验证仲裁状态
  IF v_dispute.status NOT IN ('pending', 'in_communication', 'awaiting_decision') THEN
    RAISE EXCEPTION '该仲裁当前状态 (%) 无法撤销', v_dispute.status;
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
  -- 恢复逻辑：如果已提交作品则回退到 submitted，否则回退到 in_progress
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
  
  -- 准备通知信息
  IF v_dispute.initiator_role = 'publisher' THEN
    v_target_user_id := v_dispute.creator_id;
    v_initiator_name := '发布者';
  ELSE
    v_target_user_id := v_dispute.publisher_id;
    v_initiator_name := '创作者';
  END IF;
  
  -- 发送通知给对方
  IF v_target_user_id IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, content, related_id)
    VALUES (
      v_target_user_id,
      'task_update',
      '仲裁已撤销',
      format('%s已撤销仲裁申请，任务恢复正常流程。', v_initiator_name),
      v_dispute.task_id
    );
  END IF;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;