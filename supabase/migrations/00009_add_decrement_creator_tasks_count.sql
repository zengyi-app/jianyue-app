-- 创建减少创作者任务额度的函数
CREATE OR REPLACE FUNCTION decrement_creator_tasks_count(creator_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE profiles
  SET current_tasks_count = GREATEST(current_tasks_count - 1, 0)
  WHERE id = creator_id;
END;
$$;

-- 添加注释
COMMENT ON FUNCTION decrement_creator_tasks_count IS '减少创作者当前任务数量（释放额度）';
