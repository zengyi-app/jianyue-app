-- 添加专区类型字段到 tasks 表
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS zone_type TEXT;

-- 创建专区类型枚举约束
ALTER TABLE tasks ADD CONSTRAINT zone_type_check 
CHECK (zone_type IN ('douyin', 'ecommerce', 'enterprise', 'budget_100', 'free'));

-- 为现有任务设置默认专区（可选，根据预算自动分类）
UPDATE tasks 
SET zone_type = CASE 
  WHEN budget <= 100 THEN 'budget_100'
  WHEN budget = 0 THEN 'free'
  ELSE 'douyin'
END
WHERE zone_type IS NULL;

-- 添加索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_tasks_zone_type ON tasks(zone_type);

-- 添加注释
COMMENT ON COLUMN tasks.zone_type IS '任务所属专区：douyin(抖音专区)、ecommerce(电商专区)、enterprise(企业宣传专区)、budget_100(百元专区)、free(免费专区)';