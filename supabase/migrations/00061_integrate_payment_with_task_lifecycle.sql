-- =====================================================
-- 集成支付系统到任务生命周期
-- =====================================================

-- 1. 修改任务取消触发器，添加自动退款逻辑
CREATE OR REPLACE FUNCTION handle_cancellation_approved()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_task tasks;
BEGIN
  -- 只在取消申请被同意时执行
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    -- 获取任务信息
    SELECT * INTO v_task FROM tasks WHERE id = NEW.task_id;
    
    -- 更新任务状态为已取消
    UPDATE tasks
    SET 
      status = 'cancelled',
      updated_at = NOW()
    WHERE id = NEW.task_id;
    
    -- 如果任务有担保资金，自动退款
    IF v_task.payment_status = 'in_escrow' THEN
      BEGIN
        -- 调用退款RPC函数
        PERFORM task_payment_refund(NEW.task_id);
      EXCEPTION WHEN OTHERS THEN
        -- 退款失败不影响任务取消，但记录错误
        RAISE WARNING '任务取消退款失败: %', SQLERRM;
      END;
    END IF;
    
    -- 更新取消申请状态为已完成
    NEW.status = 'completed';
    NEW.updated_at = NOW();
    
    -- 释放创作者额度（如果有选中的创作者）
    IF v_task.selected_creator_id IS NOT NULL THEN
      PERFORM update_user_stats(v_task.selected_creator_id);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 2. 创建任务完成后自动结算的触发器
CREATE OR REPLACE FUNCTION handle_task_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 只在任务状态变为completed时执行
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    -- 如果任务有担保资金且有选中的创作者，自动结算
    IF NEW.payment_status = 'in_escrow' AND NEW.selected_creator_id IS NOT NULL THEN
      BEGIN
        -- 调用结算RPC函数
        PERFORM task_payment_settle(NEW.id, NEW.selected_creator_id);
      EXCEPTION WHEN OTHERS THEN
        -- 结算失败不影响任务完成状态，但记录错误
        RAISE WARNING '任务完成结算失败: %', SQLERRM;
      END;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 创建触发器：任务完成时自动结算
DROP TRIGGER IF EXISTS trigger_handle_task_completed ON tasks;
CREATE TRIGGER trigger_handle_task_completed
  AFTER UPDATE ON tasks
  FOR EACH ROW
  WHEN (NEW.status = 'completed' AND OLD.status != 'completed')
  EXECUTE FUNCTION handle_task_completed();

COMMENT ON FUNCTION handle_task_completed() IS '处理任务完成：自动结算支付给创作者';
COMMENT ON TRIGGER trigger_handle_task_completed ON tasks IS '任务完成时自动触发结算';