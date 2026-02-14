
-- 创建函数：判断任务是否已匹配（进入过进行中状态）
CREATE OR REPLACE FUNCTION is_task_matched(p_task_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  -- 方法1：检查selected_creator_id是否不为空
  -- 方法2：检查task_status_history中是否有进入in_progress的记录
  RETURN EXISTS (
    SELECT 1 
    FROM tasks 
    WHERE id = p_task_id 
      AND selected_creator_id IS NOT NULL
  ) OR EXISTS (
    SELECT 1
    FROM task_status_history
    WHERE task_id = p_task_id
      AND to_status = 'in_progress'
  );
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION is_task_matched IS '判断任务是否已匹配（选中创作者并进入进行中状态）';

-- 创建函数：获取用户作为创作者的完成率（排除匹配前取消的任务）
CREATE OR REPLACE FUNCTION get_creator_completion_rate(p_user_id UUID)
RETURNS TABLE(
  total_matched_tasks INTEGER,
  completed_tasks INTEGER,
  completion_rate NUMERIC
) AS $$
DECLARE
  v_total INTEGER;
  v_completed INTEGER;
  v_rate NUMERIC;
BEGIN
  -- 统计已匹配的任务总数（排除匹配前取消）
  SELECT COUNT(*)
  INTO v_total
  FROM tasks
  WHERE selected_creator_id = p_user_id
    AND status IN ('in_progress', 'submitted', 'completed', 'cancelled');
  
  -- 统计已完成的任务数
  SELECT COUNT(*)
  INTO v_completed
  FROM tasks
  WHERE selected_creator_id = p_user_id
    AND status = 'completed';
  
  -- 计算完成率
  IF v_total > 0 THEN
    v_rate := ROUND((v_completed::NUMERIC / v_total::NUMERIC) * 100, 2);
  ELSE
    v_rate := 0;
  END IF;
  
  RETURN QUERY SELECT v_total, v_completed, v_rate;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_creator_completion_rate IS '获取创作者的任务完成率（排除匹配前取消的任务）';

-- 创建函数：获取用户作为发布者的完成率（排除匹配前取消的任务）
CREATE OR REPLACE FUNCTION get_publisher_completion_rate(p_user_id UUID)
RETURNS TABLE(
  total_matched_tasks INTEGER,
  completed_tasks INTEGER,
  completion_rate NUMERIC
) AS $$
DECLARE
  v_total INTEGER;
  v_completed INTEGER;
  v_rate NUMERIC;
BEGIN
  -- 统计已匹配的任务总数（排除匹配前取消）
  SELECT COUNT(*)
  INTO v_total
  FROM tasks
  WHERE publisher_id = p_user_id
    AND selected_creator_id IS NOT NULL
    AND status IN ('in_progress', 'submitted', 'completed', 'cancelled');
  
  -- 统计已完成的任务数
  SELECT COUNT(*)
  INTO v_completed
  FROM tasks
  WHERE publisher_id = p_user_id
    AND status = 'completed';
  
  -- 计算完成率
  IF v_total > 0 THEN
    v_rate := ROUND((v_completed::NUMERIC / v_total::NUMERIC) * 100, 2);
  ELSE
    v_rate := 0;
  END IF;
  
  RETURN QUERY SELECT v_total, v_completed, v_rate;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_publisher_completion_rate IS '获取发布者的任务完成率（排除匹配前取消的任务）';

-- 测试函数
DO $$
DECLARE
  test_user_id UUID;
  test_result RECORD;
BEGIN
  -- 获取一个测试用户
  SELECT id INTO test_user_id FROM profiles WHERE phone = '13881862640' LIMIT 1;
  
  IF test_user_id IS NOT NULL THEN
    -- 测试创作者完成率
    SELECT * INTO test_result FROM get_creator_completion_rate(test_user_id);
    RAISE NOTICE '创作者完成率测试 - 总任务数: %, 完成数: %, 完成率: %',
      test_result.total_matched_tasks,
      test_result.completed_tasks,
      test_result.completion_rate;
    
    -- 测试发布者完成率
    SELECT * INTO test_result FROM get_publisher_completion_rate(test_user_id);
    RAISE NOTICE '发布者完成率测试 - 总任务数: %, 完成数: %, 完成率: %',
      test_result.total_matched_tasks,
      test_result.completed_tasks,
      test_result.completion_rate;
  END IF;
END $$;
