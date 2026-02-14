
-- 为 task_submissions 表添加管理员查看权限
-- 允许管理员查看所有任务的作品提交记录，以便进行仲裁

-- 创建新的 SELECT 策略，允许管理员查看所有提交
CREATE POLICY "管理员可以查看所有提交"
ON task_submissions
FOR SELECT
TO authenticated
USING (
  -- 平台管理员（通过手机号匹配）可以查看所有提交
  EXISTS (
    SELECT 1
    FROM profiles p
    INNER JOIN platform_admins pa ON p.phone = pa.mobile
    WHERE p.id = auth.uid()
      AND pa.is_active = true
  )
);

COMMENT ON POLICY "管理员可以查看所有提交" ON task_submissions IS '允许平台管理员查看所有任务的作品提交记录，用于仲裁和纠纷处理';
