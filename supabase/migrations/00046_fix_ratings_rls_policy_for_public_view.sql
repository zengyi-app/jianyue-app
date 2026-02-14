-- 修复评价记录的RLS策略，允许所有用户查看评价记录
-- 评价记录应该是公开的，用于展示用户信用

-- 删除旧的限制性策略
DROP POLICY IF EXISTS "用户可以查看自己相关的评价" ON ratings;

-- 创建新的公开查看策略
CREATE POLICY "所有用户可以查看评价记录"
ON ratings
FOR SELECT
TO public
USING (true);

-- 保持插入策略不变（只有评价者可以创建评价）
-- 已存在的策略："用户可以创建评价" - (uid() = rater_id)

COMMENT ON POLICY "所有用户可以查看评价记录" ON ratings IS '评价记录是公开信息，用于展示用户信用分和历史评价，所有用户都可以查看';
