-- 创建增加任务申请数量的RPC函数
CREATE OR REPLACE FUNCTION increment_applications_count(task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE tasks
  SET applications_count = applications_count + 1
  WHERE id = task_id;
END;
$$;

-- 创建减少任务申请数量的RPC函数
CREATE OR REPLACE FUNCTION decrement_applications_count(task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE tasks
  SET applications_count = GREATEST(applications_count - 1, 0)
  WHERE id = task_id;
END;
$$;