
-- 创建一个函数来更新用户的任务数量统计
CREATE OR REPLACE FUNCTION update_user_task_counts(target_user_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE credit_scores
  SET 
    total_tasks_taken = COALESCE((
      SELECT COUNT(*)
      FROM task_applications ta
      WHERE ta.creator_id = target_user_id AND ta.status = 'accepted'
    ), 0),
    total_tasks_completed = COALESCE((
      SELECT COUNT(*)
      FROM task_applications ta
      JOIN tasks t ON ta.task_id = t.id
      WHERE ta.creator_id = target_user_id 
        AND ta.status = 'accepted'
        AND t.status = 'completed'
    ), 0),
    total_tasks_published = COALESCE((
      SELECT COUNT(*)
      FROM tasks t
      WHERE t.publisher_id = target_user_id
    ), 0),
    updated_at = NOW()
  WHERE user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 创建触发器函数：当任务状态变为completed时，更新相关用户的任务数量
CREATE OR REPLACE FUNCTION trigger_update_task_counts_on_task_complete()
RETURNS TRIGGER AS $$
BEGIN
  -- 如果任务状态变为completed
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
    -- 更新发布者的任务数量
    PERFORM update_user_task_counts(NEW.publisher_id);
    
    -- 更新被选中的创作者的任务数量
    IF NEW.selected_creator_id IS NOT NULL THEN
      PERFORM update_user_task_counts(NEW.selected_creator_id);
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 创建触发器函数：当申请被接受时，更新创作者的任务数量
CREATE OR REPLACE FUNCTION trigger_update_task_counts_on_application_accept()
RETURNS TRIGGER AS $$
BEGIN
  -- 如果申请状态变为accepted
  IF NEW.status = 'accepted' AND (OLD.status IS NULL OR OLD.status != 'accepted') THEN
    PERFORM update_user_task_counts(NEW.creator_id);
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 创建触发器：任务完成时更新任务数量
DROP TRIGGER IF EXISTS update_task_counts_on_task_complete ON tasks;
CREATE TRIGGER update_task_counts_on_task_complete
  AFTER UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_task_counts_on_task_complete();

-- 创建触发器：申请被接受时更新任务数量
DROP TRIGGER IF EXISTS update_task_counts_on_application_accept ON task_applications;
CREATE TRIGGER update_task_counts_on_application_accept
  AFTER INSERT OR UPDATE ON task_applications
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_task_counts_on_application_accept();

-- 批量修复所有现有用户的任务数量统计
DO $$
DECLARE
  user_record RECORD;
BEGIN
  FOR user_record IN SELECT DISTINCT user_id FROM credit_scores
  LOOP
    PERFORM update_user_task_counts(user_record.user_id);
  END LOOP;
END $$;
