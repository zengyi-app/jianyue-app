-- 修复 update_user_stats 函数，移除对 reviews 表的依赖
-- 由于新信用系统使用 ratings 表和自动计算，这个函数现在只需要更新基础统计数据

DROP FUNCTION IF EXISTS update_user_stats(uuid);

CREATE OR REPLACE FUNCTION update_user_stats(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  creator_completed_count integer;
  publisher_completed_count integer;
  current_tasks integer;
BEGIN
  -- 计算创作者统计数据
  -- 完成的任务数（作为创作者）
  SELECT COUNT(*)
  INTO creator_completed_count
  FROM tasks
  WHERE selected_creator_id = user_id AND status = 'completed';

  -- 计算发布者统计数据
  -- 完成的任务数（作为发布者）
  SELECT COUNT(*)
  INTO publisher_completed_count
  FROM tasks
  WHERE publisher_id = user_id AND status = 'completed';

  -- 计算当前任务数（pending 申请 + in_progress 任务）
  SELECT COUNT(*)
  INTO current_tasks
  FROM task_applications
  WHERE creator_id = user_id 
  AND status IN ('pending', 'accepted');

  -- 更新 profiles 表
  UPDATE profiles
  SET
    creator_completed_tasks = creator_completed_count,
    publisher_completed_tasks = publisher_completed_count,
    current_tasks = current_tasks,
    updated_at = NOW()
  WHERE id = user_id;

  -- 注意：信用分、好评率等数据现在由新信用系统（credit_scores 表）管理
  -- 不再在这里计算，而是通过 Edge Function submit-rating 自动更新
END;
$$;

COMMENT ON FUNCTION update_user_stats IS '更新用户的基础统计数据（任务数量、当前额度）。信用分由新信用系统管理。';
