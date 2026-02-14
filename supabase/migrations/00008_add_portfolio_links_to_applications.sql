-- 添加作品链接字段到任务申请表
ALTER TABLE task_applications ADD COLUMN portfolio_links text[] DEFAULT '{}';

-- 添加注释
COMMENT ON COLUMN task_applications.portfolio_links IS '代表作品链接（如抖音、B站等平台链接），适用于大文件作品';

-- 添加约束：作品集ID和作品链接至少有一个
ALTER TABLE task_applications ADD CONSTRAINT task_applications_portfolio_check 
CHECK (
  (portfolio_ids IS NOT NULL AND array_length(portfolio_ids, 1) > 0) OR 
  (portfolio_links IS NOT NULL AND array_length(portfolio_links, 1) > 0)
);
