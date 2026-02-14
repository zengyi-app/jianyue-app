
-- 创建任务取消申请表
CREATE TABLE IF NOT EXISTS task_cancellation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  responder_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  responder_note TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_task_id ON task_cancellation_requests(task_id);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_requester_id ON task_cancellation_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_responder_id ON task_cancellation_requests(responder_id);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_status ON task_cancellation_requests(status);

-- 添加注释
COMMENT ON TABLE task_cancellation_requests IS '任务取消申请表：记录进行中任务的取消申请，需要双方确认';
COMMENT ON COLUMN task_cancellation_requests.requester_id IS '发起取消申请的用户ID';
COMMENT ON COLUMN task_cancellation_requests.responder_id IS '需要响应的用户ID';
COMMENT ON COLUMN task_cancellation_requests.status IS '状态：pending-待处理, approved-已同意, rejected-已拒绝, completed-已完成取消';

-- 启用 RLS
ALTER TABLE task_cancellation_requests ENABLE ROW LEVEL SECURITY;

-- RLS 策略：用户可以查看与自己相关的取消申请
CREATE POLICY "用户可以查看相关的取消申请"
ON task_cancellation_requests
FOR SELECT
TO authenticated
USING (
  auth.uid() = requester_id 
  OR auth.uid() = responder_id
  OR auth.uid() IN (SELECT publisher_id FROM tasks WHERE id = task_id)
  OR auth.uid() IN (SELECT selected_creator_id FROM tasks WHERE id = task_id)
);

-- RLS 策略：用户可以创建取消申请
CREATE POLICY "用户可以创建取消申请"
ON task_cancellation_requests
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = requester_id
  AND (
    auth.uid() IN (SELECT publisher_id FROM tasks WHERE id = task_id)
    OR auth.uid() IN (SELECT selected_creator_id FROM tasks WHERE id = task_id)
  )
);

-- RLS 策略：响应者可以更新取消申请
CREATE POLICY "响应者可以更新取消申请"
ON task_cancellation_requests
FOR UPDATE
TO authenticated
USING (auth.uid() = responder_id)
WITH CHECK (auth.uid() = responder_id);

-- 创建函数：处理取消申请被同意的情况
CREATE OR REPLACE FUNCTION handle_cancellation_approved()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- 如果取消申请被同意，更新任务状态为已取消
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    -- 更新任务状态
    UPDATE tasks
    SET 
      status = 'cancelled',
      updated_at = NOW()
    WHERE id = NEW.task_id;
    
    -- 更新取消申请状态为已完成
    NEW.status = 'completed';
    NEW.updated_at = NOW();
    
    -- 释放创作者额度（通过更新统计数据）
    PERFORM update_user_stats(
      (SELECT selected_creator_id FROM tasks WHERE id = NEW.task_id)
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- 创建触发器：取消申请被同意时自动取消任务
DROP TRIGGER IF EXISTS trigger_handle_cancellation_approved ON task_cancellation_requests;
CREATE TRIGGER trigger_handle_cancellation_approved
  BEFORE UPDATE ON task_cancellation_requests
  FOR EACH ROW
  WHEN (NEW.status = 'approved' AND OLD.status = 'pending')
  EXECUTE FUNCTION handle_cancellation_approved();

-- 添加注释
COMMENT ON FUNCTION handle_cancellation_approved() IS '处理取消申请被同意的情况：自动取消任务并释放额度';

-- 创建仲裁表（保留接口，暂不实现完整功能）
CREATE TABLE IF NOT EXISTS task_arbitrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  cancellation_request_id UUID REFERENCES task_cancellation_requests(id) ON DELETE SET NULL,
  applicant_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  evidence TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'resolved', 'rejected')),
  admin_note TEXT,
  resolution TEXT,
  resolved_by UUID REFERENCES auth.users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 添加索引
CREATE INDEX IF NOT EXISTS idx_arbitrations_task_id ON task_arbitrations(task_id);
CREATE INDEX IF NOT EXISTS idx_arbitrations_applicant_id ON task_arbitrations(applicant_id);
CREATE INDEX IF NOT EXISTS idx_arbitrations_status ON task_arbitrations(status);

-- 添加注释
COMMENT ON TABLE task_arbitrations IS '任务仲裁表：当双方无法协商一致时，可以申请管理员仲裁（功能保留）';
COMMENT ON COLUMN task_arbitrations.status IS '状态：pending-待处理, in_review-审核中, resolved-已解决, rejected-已驳回';

-- 启用 RLS
ALTER TABLE task_arbitrations ENABLE ROW LEVEL SECURITY;

-- RLS 策略：用户可以查看自己的仲裁申请
CREATE POLICY "用户可以查看自己的仲裁申请"
ON task_arbitrations
FOR SELECT
TO authenticated
USING (
  auth.uid() = applicant_id
  OR auth.uid() IN (SELECT publisher_id FROM tasks WHERE id = task_id)
  OR auth.uid() IN (SELECT selected_creator_id FROM tasks WHERE id = task_id)
);

-- RLS 策略：用户可以创建仲裁申请
CREATE POLICY "用户可以创建仲裁申请"
ON task_arbitrations
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = applicant_id);
