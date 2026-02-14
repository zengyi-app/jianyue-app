
-- 为 credit_scores 表添加 INSERT 策略，允许系统在用户注册时自动创建记录
CREATE POLICY "系统可以创建信用分记录"
ON credit_scores
FOR INSERT
TO public
WITH CHECK (true);

-- 注释：这个策略允许触发器在用户注册时自动创建初始信用分记录
COMMENT ON POLICY "系统可以创建信用分记录" ON credit_scores IS '允许系统触发器在用户注册时自动创建初始信用分记录（默认80分）';
