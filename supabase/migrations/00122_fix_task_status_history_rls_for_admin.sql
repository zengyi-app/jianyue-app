
-- 修复 task_status_history 表的 RLS 策略，允许管理员查看所有任务的状态历史
-- 问题：管理员无法查看任务状态历史，导致仲裁页面显示"暂无状态记录"

-- 1. 删除旧的 SELECT 策略
DROP POLICY IF EXISTS "任务状态历史可查看" ON task_status_history;

-- 2. 创建新的 SELECT 策略，包含管理员权限
CREATE POLICY "任务状态历史可查看"
ON task_status_history
FOR SELECT
TO authenticated
USING (
  -- 任务参与者可以查看
  EXISTS (
    SELECT 1
    FROM tasks
    WHERE tasks.id = task_status_history.task_id
      AND (
        tasks.publisher_id = auth.uid()
        OR tasks.selected_creator_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM task_applications
          WHERE task_applications.task_id = tasks.id
            AND task_applications.creator_id = auth.uid()
        )
      )
  )
  -- 或者用户是平台管理员（通过手机号匹配）
  OR EXISTS (
    SELECT 1
    FROM profiles p
    INNER JOIN platform_admins pa ON p.phone = pa.mobile
    WHERE p.id = auth.uid()
      AND pa.is_active = true
  )
);

COMMENT ON POLICY "任务状态历史可查看" ON task_status_history IS '允许任务参与者和平台管理员查看任务状态历史，管理员通过手机号匹配';
