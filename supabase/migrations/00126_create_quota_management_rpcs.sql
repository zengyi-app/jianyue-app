
-- ==================== 额度点管理 RPC 函数 ====================

-- 1. 检查用户是否有足够的额度点
CREATE OR REPLACE FUNCTION check_user_quota_available(
  p_user_id UUID,
  p_required_points INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  available_points INTEGER;
  used_points INTEGER;
BEGIN
  -- 获取用户的可用额度点和已使用点数
  SELECT credit_quota_points, quota_points_used
  INTO available_points, used_points
  FROM profiles
  WHERE id = p_user_id;
  
  -- 检查是否有足够的额度点
  RETURN (available_points - used_points) >= p_required_points;
END;
$$;

COMMENT ON FUNCTION check_user_quota_available IS '检查用户是否有足够的额度点接单';

-- 2. 扣减用户额度点（申请任务时）
CREATE OR REPLACE FUNCTION deduct_user_quota_points(
  p_user_id UUID,
  p_task_id UUID,
  p_points INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  available_points INTEGER;
  used_points INTEGER;
  result JSONB;
BEGIN
  -- 获取用户当前额度点
  SELECT credit_quota_points, quota_points_used
  INTO available_points, used_points
  FROM profiles
  WHERE id = p_user_id
  FOR UPDATE; -- 锁定行，防止并发问题
  
  -- 检查额度点是否足够
  IF (available_points - used_points) < p_points THEN
    result := jsonb_build_object(
      'success', false,
      'error', '额度点不足',
      'available', available_points - used_points,
      'required', p_points
    );
    RETURN result;
  END IF;
  
  -- 扣减额度点
  UPDATE profiles
  SET quota_points_used = quota_points_used + p_points
  WHERE id = p_user_id;
  
  result := jsonb_build_object(
    'success', true,
    'available', available_points - used_points - p_points,
    'used', used_points + p_points
  );
  
  RETURN result;
END;
$$;

COMMENT ON FUNCTION deduct_user_quota_points IS '扣减用户额度点（申请任务时调用）';

-- 3. 返还用户额度点（任务结束/取消时）
CREATE OR REPLACE FUNCTION refund_user_quota_points(
  p_user_id UUID,
  p_task_id UUID,
  p_points INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  available_points INTEGER;
  used_points INTEGER;
  result JSONB;
BEGIN
  -- 获取用户当前额度点
  SELECT credit_quota_points, quota_points_used
  INTO available_points, used_points
  FROM profiles
  WHERE id = p_user_id
  FOR UPDATE; -- 锁定行，防止并发问题
  
  -- 返还额度点（确保不会小于0）
  UPDATE profiles
  SET quota_points_used = GREATEST(0, quota_points_used - p_points)
  WHERE id = p_user_id;
  
  result := jsonb_build_object(
    'success', true,
    'available', available_points - GREATEST(0, used_points - p_points),
    'used', GREATEST(0, used_points - p_points)
  );
  
  RETURN result;
END;
$$;

COMMENT ON FUNCTION refund_user_quota_points IS '返还用户额度点（任务结束/取消时调用）';

-- 4. 获取用户额度点详情
CREATE OR REPLACE FUNCTION get_user_quota_details(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  user_credit_score DECIMAL;
  total_points INTEGER;
  used_points INTEGER;
  result JSONB;
BEGIN
  -- 获取用户信用分
  SELECT overall_score INTO user_credit_score
  FROM credit_scores
  WHERE user_id = p_user_id;
  
  -- 获取用户额度点
  SELECT credit_quota_points, quota_points_used
  INTO total_points, used_points
  FROM profiles
  WHERE id = p_user_id;
  
  -- 构建返回结果
  result := jsonb_build_object(
    'credit_score', COALESCE(user_credit_score, 80),
    'total_points', COALESCE(total_points, 3),
    'used_points', COALESCE(used_points, 0),
    'available_points', COALESCE(total_points, 3) - COALESCE(used_points, 0)
  );
  
  RETURN result;
END;
$$;

COMMENT ON FUNCTION get_user_quota_details IS '获取用户额度点详情（总额度、已使用、可用）';

-- 5. 创建任务状态变化时自动处理额度点的触发器函数
CREATE OR REPLACE FUNCTION handle_task_quota_on_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  task_cost INTEGER;
  creator_id UUID;
BEGIN
  -- 获取任务消耗点数和创作者ID
  task_cost := NEW.quota_points_cost;
  
  -- 如果任务从进行中变为已完成或已取消，返还额度点
  IF OLD.status IN ('in_progress', 'pending_review', 'pending_creator_confirm', 'pending_publisher_confirm')
     AND NEW.status IN ('completed', 'cancelled') THEN
    
    -- 查找任务的创作者（被选中的申请者）
    SELECT creator_id INTO creator_id
    FROM tasks
    WHERE id = NEW.id;
    
    IF creator_id IS NOT NULL THEN
      -- 返还额度点
      PERFORM refund_user_quota_points(creator_id, NEW.id, task_cost);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 6. 创建触发器：任务状态变化时自动处理额度点
DROP TRIGGER IF EXISTS trigger_handle_task_quota_on_status_change ON tasks;

CREATE TRIGGER trigger_handle_task_quota_on_status_change
AFTER UPDATE OF status ON tasks
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION handle_task_quota_on_status_change();

COMMENT ON FUNCTION handle_task_quota_on_status_change IS '任务状态变化时自动处理额度点的返还';
