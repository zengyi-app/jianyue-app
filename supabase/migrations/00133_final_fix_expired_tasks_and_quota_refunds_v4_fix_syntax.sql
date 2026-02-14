-- 1. 为 tasks 表增加取消原因字段
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

-- 2. 增强任务额度返还触发器函数
CREATE OR REPLACE FUNCTION public.handle_task_quota_on_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_task_cost INTEGER;
  v_application RECORD;
BEGIN
  -- 获取任务消耗的额度点
  v_task_cost := COALESCE(NEW.quota_points_cost, 0);
  
  -- 如果任务消耗为0，不需要处理
  IF v_task_cost = 0 THEN
    RETURN NEW;
  END IF;
  
  -- 当任务状态变为已取消 (cancelled) 时
  IF NEW.status = 'cancelled' AND OLD.status != 'cancelled' THEN
    
    -- A. 返还已选中的创作者额度 (如果存在)
    IF NEW.selected_creator_id IS NOT NULL THEN
      PERFORM refund_user_quota_points(NEW.selected_creator_id, NEW.id, v_task_cost);
    END IF;
    
    -- B. 重要：返还所有待定 (pending) 申请者的额度
    FOR v_application IN 
      SELECT id, creator_id 
      FROM task_applications 
      WHERE task_id = NEW.id AND status = 'pending'
    LOOP
      -- 返还申请者额度
      PERFORM refund_user_quota_points(v_application.creator_id, NEW.id, v_task_cost);
      
      -- 更新申请状态为已拒绝 (rejected) 表示该次招募已关闭
      UPDATE task_applications 
      SET status = 'rejected'
      WHERE id = v_application.id;
      
      -- 发送通知给申请者
      INSERT INTO notifications (user_id, type, title, content, related_id)
      VALUES (
        v_application.creator_id,
        'application_rejected',
        '任务已取消',
        format('任务【%s】已由发布者或系统取消，您的申请已关闭，额度点已返还。', NEW.task_number),
        NEW.id
      );
    END LOOP;
    
  -- 当任务状态变为完成 (completed) 或 仲裁完成 (arbitration_completed) 时
  ELSIF NEW.status IN ('completed', 'arbitration_completed') 
     AND OLD.status NOT IN ('completed', 'arbitration_completed', 'cancelled') THEN
    
    IF NEW.selected_creator_id IS NOT NULL THEN
      PERFORM refund_user_quota_points(NEW.selected_creator_id, NEW.id, v_task_cost);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$function$;

-- 3. 创建自动清理过期任务的函数
CREATE OR REPLACE FUNCTION public.cancel_expired_tasks()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_cancelled_count INTEGER := 0;
  v_task_record RECORD;
BEGIN
  -- 查找所有已过期且处于可申请状态 (published) 的任务
  FOR v_task_record IN 
    SELECT id, task_number, publisher_id
    FROM tasks
    WHERE status = 'published'
      AND deadline < NOW()
  LOOP
    -- 更新任务状态为已取消
    UPDATE tasks
    SET 
      status = 'cancelled',
      cancellation_reason = '系统自动清理：任务已过招募截止日期仍未选定创作者',
      updated_at = NOW()
    WHERE id = v_task_record.id;
    
    -- 发送通知给发布者
    INSERT INTO notifications (user_id, type, title, content, related_id)
    VALUES (
      v_task_record.publisher_id,
      'task_cancelled',
      '任务已过期自动取消',
      format('您的任务【%s】因到截止日期仍未选定创作者，系统已自动取消任务。如果有托管资金将原路退回。', v_task_record.task_number),
      v_task_record.id
    );
    
    v_cancelled_count := v_cancelled_count + 1;
  END LOOP;
  
  RETURN json_build_object(
    'success', true,
    'cancelled_count', v_cancelled_count,
    'message', format('成功清理了 %s 个过期任务', v_cancelled_count)
  );
END;
$function$;

-- 立即执行清理
SELECT cancel_expired_tasks();
