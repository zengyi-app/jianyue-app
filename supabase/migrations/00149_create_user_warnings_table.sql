-- 创建用户警告表
CREATE TABLE IF NOT EXISTS public.user_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  warning_type text NOT NULL DEFAULT 'general',
  reason text NOT NULL,
  created_by uuid NOT NULL REFERENCES platform_admins(id),
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_user_warnings_user_id ON user_warnings(user_id);
CREATE INDEX IF NOT EXISTS idx_user_warnings_created_by ON user_warnings(created_by);
CREATE INDEX IF NOT EXISTS idx_user_warnings_created_at ON user_warnings(created_at DESC);

-- 添加注释
COMMENT ON TABLE user_warnings IS '用户警告记录表';
COMMENT ON COLUMN user_warnings.id IS '警告ID';
COMMENT ON COLUMN user_warnings.user_id IS '被警告的用户ID';
COMMENT ON COLUMN user_warnings.warning_type IS '警告类型：general-一般警告, behavior-行为警告, quality-质量警告';
COMMENT ON COLUMN user_warnings.reason IS '警告原因';
COMMENT ON COLUMN user_warnings.created_by IS '发出警告的管理员ID';
COMMENT ON COLUMN user_warnings.is_read IS '用户是否已读';
COMMENT ON COLUMN user_warnings.created_at IS '创建时间';
COMMENT ON COLUMN user_warnings.updated_at IS '更新时间';

-- 启用 RLS
ALTER TABLE user_warnings ENABLE ROW LEVEL SECURITY;

-- 用户可以查看自己的警告
CREATE POLICY "用户可以查看自己的警告"
  ON user_warnings
  FOR SELECT
  USING (user_id = uid());

-- 管理员可以查看所有警告
CREATE POLICY "管理员可以查看所有警告"
  ON user_warnings
  FOR SELECT
  USING (check_is_admin());

-- 管理员可以创建警告
CREATE POLICY "管理员可以创建警告"
  ON user_warnings
  FOR INSERT
  WITH CHECK (check_is_admin());

-- 用户可以标记自己的警告为已读
CREATE POLICY "用户可以标记自己的警告为已读"
  ON user_warnings
  FOR UPDATE
  USING (user_id = uid())
  WITH CHECK (user_id = uid());
