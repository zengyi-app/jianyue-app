-- 修改portfolios表，默认审核状态为已通过
ALTER TABLE portfolios 
ALTER COLUMN is_approved SET DEFAULT true;

-- 更新所有现有的未审核作品为已通过
UPDATE portfolios 
SET is_approved = true 
WHERE is_approved = false;