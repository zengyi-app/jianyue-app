-- 创建触发器：任务完成或仲裁完成时自动返还额度点
-- 确保纠纷中的任务占用额度点，直到仲裁完成才返还

-- 1. 创建函数：任务状态变化时处理额度点
CREATE OR REPLACE FUNCTION handle_task_quota_on_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  task_cost INTEGER;
BEGIN
  -- 只处理有创作者的任务
  IF NEW.selected_creator_id IS NULL THEN
    RETURN NEW;
  END IF;
  
  -- 获取任务消耗的额度点
  task_cost := COALESCE(NEW.quota_points_cost, 0);
  
  -- 如果任务消耗为0，不需要处理
  IF task_cost = 0 THEN
    RETURN NEW;
  END IF;
  
  -- 当任务状态变为以下状态时，返还额度点：
  -- 1. completed（任务正常完成）
  -- 2. cancelled（任务取消）
  -- 3. arbitration_completed（仲裁完成）
  IF NEW.status IN ('completed', 'cancelled', 'arbitration_completed') 
     AND OLD.status NOT IN ('completed', 'cancelled', 'arbitration_completed') THEN
    
    -- 返还额度点
    UPDATE profiles
    SET quota_points_used = GREATEST(0, COALESCE(quota_points_used, 0) - task_cost)
    WHERE id = NEW.selected_creator_id;
    
    RAISE NOTICE '任务 % 状态变为 %，已返还 % 个额度点给创作者 %',
      NEW.task_number,
      NEW.status,
      task_cost,
      NEW.selected_creator_id;
  END IF;
  
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION handle_task_quota_on_status_change IS '任务状态变化时自动处理额度点（完成/取消/仲裁完成时返还）';

-- 2. 创建触发器
DROP TRIGGER IF EXISTS trigger_handle_task_quota_on_status_change ON tasks;

CREATE TRIGGER trigger_handle_task_quota_on_status_change
AFTER UPDATE OF status ON tasks
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION handle_task_quota_on_status_change();

COMMENT ON TRIGGER trigger_handle_task_quota_on_status_change ON tasks IS '任务状态变化时自动处理额度点';

-- 3. 验证触发器创建成功
DO $$
BEGIN
  RAISE NOTICE '=== 额度点触发器创建成功 ===';
  RAISE NOTICE '触发器规则：';
  RAISE NOTICE '1. 任务状态变为 completed（正常完成）→ 返还额度点';
  RAISE NOTICE '2. 任务状态变为 cancelled（取消）→ 返还额度点';
  RAISE NOTICE '3. 任务状态变为 arbitration_completed（仲裁完成）→ 返还额度点';
  RAISE NOTICE '4. 任务状态为 in_progress 或 submitted（包括纠纷中）→ 继续占用额度点';
END;
$$;
