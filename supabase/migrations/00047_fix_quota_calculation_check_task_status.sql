-- 修复额度计算逻辑：只计算真正占用额度的任务
-- 问题：当前函数计算所有 accepted 状态的申请，没有检查任务是否已完成
-- 修复：只计算 pending 申请 + accepted 且任务未完成的申请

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

  -- 修复：计算当前任务数（只计算真正占用额度的任务）
  -- 1. pending 状态的申请（等待发布者选择）
  -- 2. accepted 状态且任务未完成的（进行中的任务）
  -- 排除：任务已完成、已取消的申请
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
    publisher_total_tasks = publisher_completed_count,
    current_tasks_count = current_tasks,
    updated_at = NOW()
  WHERE id = user_id;

  -- 注意：信用分、好评率等数据现在由新信用系统（credit_scores 表）管理
  -- 不再在这里计算，而是通过 Edge Function submit-rating 自动更新
END;
$$;

COMMENT ON FUNCTION update_user_stats IS '更新用户的基础统计数据（任务数量、当前额度）。额度计算只包含真正占用额度的任务（申请中或进行中）。信用分由新信用系统管理。';
