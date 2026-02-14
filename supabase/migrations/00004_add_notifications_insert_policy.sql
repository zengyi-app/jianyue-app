-- 添加通知表的插入策略
-- 允许认证用户为其他用户创建通知（用于系统通知）
CREATE POLICY "认证用户可以创建通知"
ON notifications
FOR INSERT
TO authenticated
WITH CHECK (true);

-- 注释：这个策略允许任何认证用户创建通知
-- 这是必要的，因为：
-- 1. 发布者需要为创作者创建通知（任务申请）
-- 2. 创作者需要为发布者创建通知（提交作品）
-- 3. 系统需要为用户创建各种通知
