-- =====================================================
-- 修复任务取消时自动退款的触发器
-- =====================================================

-- 问题：之前的触发器只在取消申请被同意时触发退款
-- 但是如果任务是直接取消的（没有通过取消申请流程），退款不会执行
-- 解决方案：创建一个新的触发器，在任务状态变为cancelled时自动执行退款

-- 创建任务取消时自动退款的触发器函数
CREATE OR REPLACE FUNCTION handle_task_cancelled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 只在任务状态变为cancelled时执行
  IF NEW.status = 'cancelled' AND OLD.status != 'cancelled' THEN
    -- 如果任务有担保资金，自动退款
    IF NEW.payment_status = 'in_escrow' THEN
      BEGIN
        -- 调用退款RPC函数
        PERFORM task_payment_refund(NEW.id);
        RAISE NOTICE '任务取消，自动退款成功: task_id=%', NEW.id;
      EXCEPTION WHEN OTHERS THEN
        -- 退款失败记录错误，但不影响任务取消
        RAISE WARNING '任务取消自动退款失败: task_id=%, error=%', NEW.id, SQLERRM;
      END;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 创建触发器：任务取消时自动退款
DROP TRIGGER IF EXISTS trigger_handle_task_cancelled ON tasks;
CREATE TRIGGER trigger_handle_task_cancelled
  AFTER UPDATE ON tasks
  FOR EACH ROW
  WHEN (NEW.status = 'cancelled' AND OLD.status != 'cancelled')
  EXECUTE FUNCTION handle_task_cancelled();

COMMENT ON FUNCTION handle_task_cancelled() IS '处理任务取消：自动退款给发布者（无论是通过哪种方式取消的）';
COMMENT ON TRIGGER trigger_handle_task_cancelled ON tasks IS '任务取消时自动触发退款';

-- 说明：
-- 1. 这个触发器会在任务状态变为cancelled时自动执行
-- 2. 无论是通过取消申请流程还是直接取消，都会触发退款
-- 3. 退款失败不会影响任务取消状态，但会记录警告日志
-- 4. 这样可以确保所有取消的任务都能正确退款