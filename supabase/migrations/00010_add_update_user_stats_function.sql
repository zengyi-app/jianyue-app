-- 创建更新用户统计数据的函数
CREATE OR REPLACE FUNCTION update_user_stats(user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  creator_completed_count integer;
  creator_ontime_count integer;
  creator_total_reviews integer;
  creator_total_rating numeric;
  publisher_completed_count integer;
  publisher_total_reviews integer;
  publisher_total_rating numeric;
  current_tasks integer;
BEGIN
  -- 计算创作者统计数据
  -- 完成的任务数（作为创作者）
  SELECT COUNT(*)
  INTO creator_completed_count
  FROM tasks
  WHERE selected_creator_id = user_id AND status = 'completed';

  -- 按时完成的任务数
  SELECT COUNT(*)
  INTO creator_ontime_count
  FROM reviews
  WHERE reviewee_id = user_id AND is_ontime = true;

  -- 创作者收到的评价
  SELECT COUNT(*), COALESCE(AVG(rating), 0)
  INTO creator_total_reviews, creator_total_rating
  FROM reviews
  WHERE reviewee_id = user_id
  AND reviewer_id IN (SELECT publisher_id FROM tasks WHERE selected_creator_id = user_id);

  -- 计算发布者统计数据
  -- 完成的任务数（作为发布者）
  SELECT COUNT(*)
  INTO publisher_completed_count
  FROM tasks
  WHERE publisher_id = user_id AND status = 'completed';

  -- 发布者收到的评价
  SELECT COUNT(*), COALESCE(AVG(rating), 0)
  INTO publisher_total_reviews, publisher_total_rating
  FROM reviews
  WHERE reviewee_id = user_id
  AND reviewer_id IN (SELECT selected_creator_id FROM tasks WHERE publisher_id = user_id);

  -- 计算当前任务数（pending 申请 + in_progress 任务）
  SELECT COUNT(*)
  INTO current_tasks
  FROM task_applications
  WHERE creator_id = user_id 
  AND status IN ('pending', 'accepted');

  -- 更新 profiles 表
  UPDATE profiles
  SET
    creator_total_tasks = creator_completed_count,
    creator_completion_rate = CASE 
      WHEN creator_total_reviews > 0 
      THEN ROUND((creator_completed_count::numeric / creator_total_reviews * 100), 2)
      ELSE 0 
    END,
    creator_ontime_rate = CASE 
      WHEN creator_completed_count > 0 
      THEN ROUND((creator_ontime_count::numeric / creator_completed_count * 100), 2)
      ELSE 0 
    END,
    creator_rating = ROUND(creator_total_rating, 1),
    publisher_total_tasks = publisher_completed_count,
    publisher_completion_rate = CASE 
      WHEN publisher_total_reviews > 0 
      THEN ROUND((publisher_completed_count::numeric / publisher_total_reviews * 100), 2)
      ELSE 0 
    END,
    publisher_rating = ROUND(publisher_total_rating, 1),
    current_tasks_count = current_tasks,
    updated_at = now()
  WHERE id = user_id;
END;
$$;

-- 添加注释
COMMENT ON FUNCTION update_user_stats IS '更新用户的统计数据（信用评分、任务数量、当前额度）';
