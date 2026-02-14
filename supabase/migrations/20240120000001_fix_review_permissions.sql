-- 修复评价权限：只允许任务双方评价

-- 1. 删除旧的评价创建策略
DROP POLICY IF EXISTS "用户可以创建评价" ON reviews;

-- 2. 创建新的评价创建策略：只有任务的发布者或被选中的创作者可以评价
CREATE POLICY "任务双方可以创建评价" ON reviews
  FOR INSERT 
  TO authenticated 
  WITH CHECK (
    reviewer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = reviews.task_id
        AND tasks.status = 'completed'
        AND (
          tasks.publisher_id = auth.uid()
          OR tasks.selected_creator_id = auth.uid()
        )
    )
  );

-- 3. 添加注释
COMMENT ON POLICY "任务双方可以创建评价" ON reviews IS '只有任务的发布者或被选中的创作者可以在任务完成后评价';
