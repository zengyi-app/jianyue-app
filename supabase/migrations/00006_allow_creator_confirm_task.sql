-- 添加策略：允许选中的创作者确认任务
CREATE POLICY "选中的创作者可以确认任务"
ON tasks
FOR UPDATE
TO authenticated
USING (selected_creator_id = uid())
WITH CHECK (selected_creator_id = uid());

-- 添加注释
COMMENT ON POLICY "选中的创作者可以确认任务" ON tasks IS '允许被选中的创作者更新任务确认状态';
