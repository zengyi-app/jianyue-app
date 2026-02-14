
-- 为争议类型添加创作者视角的选项
-- 扩展 disputes 表的 dispute_type 字段，支持双角色争议类型

-- 删除旧的 CHECK 约束
ALTER TABLE disputes DROP CONSTRAINT IF EXISTS disputes_dispute_type_check;

-- 添加新的 CHECK 约束，包含创作者视角的争议类型
ALTER TABLE disputes ADD CONSTRAINT disputes_dispute_type_check 
CHECK (dispute_type IN (
  -- 发布者视角的争议类型
  'quality_issue',              -- 质量问题
  'delivery_delay',             -- 交付延迟
  'requirement_mismatch',       -- 需求不符
  'communication_issue',        -- 沟通问题
  'other',                      -- 其他
  
  -- 创作者视角的争议类型
  'publisher_unresponsive',     -- 对方失联，任务无法推进
  'frequent_requirement_changes', -- 对方频繁变更或增加需求
  'unreasonable_rejection',     -- 对方无合理理由拒绝验收
  'extra_work_demand',          -- 对方要求合同外的免费工作
  'publisher_violation'         -- 对方存在违规行为
));

COMMENT ON COLUMN disputes.dispute_type IS '争议类型：
发布者视角：quality_issue（质量问题）、delivery_delay（交付延迟）、requirement_mismatch（需求不符）、communication_issue（沟通问题）、other（其他）
创作者视角：publisher_unresponsive（对方失联）、frequent_requirement_changes（频繁变更需求）、unreasonable_rejection（无理拒绝验收）、extra_work_demand（要求额外工作）、publisher_violation（违规行为）';
