-- 任务问答区功能
-- 1. 问答记录表
CREATE TABLE task_qa (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES task_qa(id) ON DELETE CASCADE, -- 父留言ID，用于回复
  content TEXT NOT NULL,
  is_folded BOOLEAN DEFAULT FALSE, -- 是否被折叠
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. 举报记录表
CREATE TABLE task_qa_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qa_id UUID NOT NULL REFERENCES task_qa(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, reviewed, rejected
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(qa_id, reporter_id) -- 每个用户对同一条留言只能举报一次
);

-- 3. 问答区禁言用户表
CREATE TABLE qa_banned_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  banned_until TIMESTAMPTZ, -- null表示永久禁言
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 创建索引
CREATE INDEX idx_task_qa_task_id ON task_qa(task_id);
CREATE INDEX idx_task_qa_user_id ON task_qa(user_id);
CREATE INDEX idx_task_qa_parent_id ON task_qa(parent_id);
CREATE INDEX idx_task_qa_created_at ON task_qa(created_at DESC);
CREATE INDEX idx_task_qa_reports_qa_id ON task_qa_reports(qa_id);
CREATE INDEX idx_qa_banned_users_user_id ON qa_banned_users(user_id);

-- RLS策略
ALTER TABLE task_qa ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_qa_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE qa_banned_users ENABLE ROW LEVEL SECURITY;

-- task_qa表策略
-- 所有人可查看未折叠的留言
CREATE POLICY "任何人可查看未折叠的问答"
  ON task_qa FOR SELECT
  USING (is_folded = FALSE);

-- 任务发布者可查看所有留言（包括已折叠的）
CREATE POLICY "任务发布者可查看所有问答"
  ON task_qa FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_qa.task_id
      AND tasks.publisher_id = auth.uid()
    )
  );

-- 信用分≥85且未被禁言的用户可发表留言
CREATE POLICY "高信用用户可发表问答"
  ON task_qa FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND parent_id IS NULL -- 只能发表顶级留言，不能直接回复
    AND NOT EXISTS (
      SELECT 1 FROM qa_banned_users
      WHERE qa_banned_users.user_id = auth.uid()
      AND (banned_until IS NULL OR banned_until > NOW())
    )
    AND EXISTS (
      SELECT 1 FROM credit_scores
      WHERE credit_scores.user_id = auth.uid()
      AND credit_scores.overall_score >= 85
    )
  );

-- 任务发布者可回复留言
CREATE POLICY "任务发布者可回复问答"
  ON task_qa FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND parent_id IS NOT NULL -- 必须是回复
    AND EXISTS (
      SELECT 1 FROM task_qa AS parent
      JOIN tasks ON tasks.id = parent.task_id
      WHERE parent.id = task_qa.parent_id
      AND tasks.publisher_id = auth.uid()
    )
  );

-- 任务发布者可折叠留言
CREATE POLICY "任务发布者可折叠问答"
  ON task_qa FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_qa.task_id
      AND tasks.publisher_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_qa.task_id
      AND tasks.publisher_id = auth.uid()
    )
  );

-- task_qa_reports表策略
-- 所有登录用户可举报
CREATE POLICY "登录用户可举报问答"
  ON task_qa_reports FOR INSERT
  WITH CHECK (auth.uid() = reporter_id);

-- 用户可查看自己的举报记录
CREATE POLICY "用户可查看自己的举报记录"
  ON task_qa_reports FOR SELECT
  USING (auth.uid() = reporter_id);

-- qa_banned_users表策略
-- 所有人可查看禁言列表（用于前端权限判断）
CREATE POLICY "任何人可查看禁言列表"
  ON qa_banned_users FOR SELECT
  USING (TRUE);

-- 添加评论
COMMENT ON TABLE task_qa IS '任务问答区留言表';
COMMENT ON TABLE task_qa_reports IS '问答区举报记录表';
COMMENT ON TABLE qa_banned_users IS '问答区禁言用户表';
COMMENT ON COLUMN task_qa.parent_id IS '父留言ID，null表示顶级留言，非null表示回复';
COMMENT ON COLUMN task_qa.is_folded IS '是否被发布者折叠';
COMMENT ON COLUMN qa_banned_users.banned_until IS '禁言到期时间，null表示永久禁言';