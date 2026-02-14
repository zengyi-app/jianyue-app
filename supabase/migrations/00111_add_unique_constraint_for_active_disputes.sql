
-- 为 disputes 表添加唯一约束，确保同一任务只能有一条未解决的仲裁申请
-- 防止发布者和创作者同时申请仲裁，导致管理员后台出现同一任务的多条仲裁记录

-- 创建部分唯一索引（只对未解决的仲裁生效）
-- 允许同一任务在解决后再次申请仲裁（如果需要）
CREATE UNIQUE INDEX IF NOT EXISTS idx_disputes_task_id_active_unique
ON disputes (task_id)
WHERE status IN ('pending', 'in_communication', 'awaiting_decision');

COMMENT ON INDEX idx_disputes_task_id_active_unique IS '确保同一任务只能有一条未解决的仲裁申请（pending、in_communication、awaiting_decision 状态）';

-- 验证现有数据是否符合约束
DO $$
DECLARE
  v_duplicate_count INTEGER;
BEGIN
  -- 检查是否存在重复的未解决仲裁
  SELECT COUNT(*) INTO v_duplicate_count
  FROM (
    SELECT task_id, COUNT(*) as cnt
    FROM disputes
    WHERE status IN ('pending', 'in_communication', 'awaiting_decision')
    GROUP BY task_id
    HAVING COUNT(*) > 1
  ) duplicates;

  IF v_duplicate_count > 0 THEN
    RAISE NOTICE '警告：发现 % 个任务存在多条未解决的仲裁申请，需要手动处理', v_duplicate_count;
  ELSE
    RAISE NOTICE '验证通过：所有任务的未解决仲裁申请都是唯一的';
  END IF;
END $$;
