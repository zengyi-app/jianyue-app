
-- 修复task_qa表的RLS策略无限递归问题

-- 1. 删除导致递归的策略
DROP POLICY IF EXISTS "任务发布者可回复问答" ON task_qa;

-- 2. 创建辅助函数：检查用户是否是任务发布者（使用SECURITY DEFINER避免递归）
CREATE OR REPLACE FUNCTION is_task_publisher(p_task_id UUID, p_user_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM tasks
    WHERE id = p_task_id
      AND publisher_id = p_user_id
  );
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION is_task_publisher IS '检查用户是否是任务发布者（SECURITY DEFINER避免RLS递归）';

-- 3. 创建辅助函数：获取问答的task_id（使用SECURITY DEFINER避免递归）
CREATE OR REPLACE FUNCTION get_qa_task_id(p_qa_id UUID)
RETURNS UUID
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task_id UUID;
BEGIN
  SELECT task_id INTO v_task_id
  FROM task_qa
  WHERE id = p_qa_id;
  
  RETURN v_task_id;
END;
$$ LANGUAGE plpgsql STABLE;

COMMENT ON FUNCTION get_qa_task_id IS '获取问答的task_id（SECURITY DEFINER避免RLS递归）';

-- 4. 重新创建"任务发布者可回复问答"策略（使用辅助函数避免递归）
CREATE POLICY "任务发布者可回复问答"
ON task_qa
FOR INSERT
TO public
WITH CHECK (
  uid() = user_id
  AND parent_id IS NOT NULL
  AND is_task_publisher(get_qa_task_id(parent_id), uid())
);

COMMENT ON POLICY "任务发布者可回复问答" ON task_qa IS '任务发布者可以回复问答（使用SECURITY DEFINER函数避免递归）';

-- 5. 验证策略
DO $$
BEGIN
  RAISE NOTICE '已修复task_qa表的RLS策略递归问题';
  RAISE NOTICE '- 删除了导致递归的旧策略';
  RAISE NOTICE '- 创建了is_task_publisher和get_qa_task_id辅助函数';
  RAISE NOTICE '- 重新创建了"任务发布者可回复问答"策略';
END $$;
