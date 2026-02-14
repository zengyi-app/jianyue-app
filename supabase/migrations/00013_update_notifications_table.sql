-- 添加缺失的字段
ALTER TABLE notifications 
ADD COLUMN IF NOT EXISTS related_type VARCHAR(50) DEFAULT 'task',
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- 修改 related_id 类型（如果需要支持 BIGINT）
-- 注意：如果已有数据，需要谨慎处理

-- 创建索引（如果不存在）
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

-- 添加注释
COMMENT ON COLUMN notifications.type IS '通知类型: task_apply(任务申请), apply_full(申请满额), match_success(匹配成功), selected(被选中), application_rejected(申请被拒), work_submitted(作品提交), review_passed(验收通过), need_revision(需修改), task_completed(任务完成), task_cancelled(任务取消)';

COMMENT ON COLUMN notifications.related_type IS '关联类型: task(任务), user(用户), system(系统)';

COMMENT ON COLUMN notifications.metadata IS '扩展数据: {task_id, task_title, creator_name, applicant_count, action_url}';