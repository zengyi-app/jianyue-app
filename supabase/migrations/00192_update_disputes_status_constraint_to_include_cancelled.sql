-- 更新 disputes 表的 status 约束，添加 'cancelled' 状态
ALTER TABLE disputes DROP CONSTRAINT IF EXISTS disputes_status_check;
ALTER TABLE disputes ADD CONSTRAINT disputes_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_communication'::text, 'awaiting_decision'::text, 'resolved'::text, 'closed'::text, 'cancelled'::text]));

-- 顺便检查并更新 decision 约束，可能需要允许 NULL（如果是撤销的仲裁）
-- 现有的约束是：CHECK ((decision = ANY (ARRAY['support_publisher'::text, 'support_creator'::text, 'compromise'::text])))
-- 如果 decision 列允许 NULL，则撤销时不需要处理。
-- 检查一下 decision 是否可以为 NULL
ALTER TABLE disputes ALTER COLUMN decision DROP NOT NULL;
