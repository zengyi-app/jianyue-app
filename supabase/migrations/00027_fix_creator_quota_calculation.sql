
-- 修复创作者额度计算逻辑
-- 只计算真正占用额度的任务：pending（申请中）和 accepted 且任务未完成的
CREATE OR REPLACE FUNCTION public.update_user_stats(user_id uuid)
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

  -- 修复：计算当前任务数（只计算真正占用额度的任务）
  -- 1. pending 状态的申请（等待发布者选择）
  -- 2. accepted 状态且任务未完成的（进行中的任务）
  -- 排除：任务已完成、已取消、已拒绝的申请
  SELECT COUNT(*)
  INTO current_tasks
  FROM task_applications ta
  JOIN tasks t ON ta.task_id = t.id
  WHERE ta.creator_id = user_id 
  AND (
    -- 申请中（等待结果）
    ta.status = 'pending'
    OR 
    -- 已接受但任务未完成（进行中）
    (ta.status = 'accepted' AND t.status NOT IN ('completed', 'cancelled'))
  );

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
COMMENT ON FUNCTION public.update_user_stats(uuid) IS '更新用户统计数据，包括创作者和发布者的各项指标。额度计算只包含真正占用额度的任务（申请中或进行中）。';
