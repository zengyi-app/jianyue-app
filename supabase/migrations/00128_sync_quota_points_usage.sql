-- 修复：同步所有用户的额度点使用情况，确保与实际进行中的任务一致
-- 问题：部分用户的 quota_points_used 与实际进行中的任务不匹配

-- 1. 创建函数：重新计算用户已使用的额度点
CREATE OR REPLACE FUNCTION recalculate_user_quota_points_used(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  total_used_points INTEGER;
BEGIN
  -- 计算用户所有进行中任务消耗的额度点总和
  -- 进行中的任务包括：in_progress（进行中）、submitted（已提交作品，等待验收）
  -- 注意：纠纷中的任务也应该占用额度点，直到仲裁完成
  SELECT COALESCE(SUM(t.quota_points_cost), 0)
  INTO total_used_points
  FROM tasks t
  WHERE t.selected_creator_id = p_user_id
    AND t.status IN ('in_progress', 'submitted')
    AND t.status != 'arbitration_completed'; -- 仲裁完成的任务不占用额度点
  
  RETURN total_used_points;
END;
$$;

COMMENT ON FUNCTION recalculate_user_quota_points_used IS '重新计算用户已使用的额度点（基于实际进行中的任务）';

-- 2. 同步所有用户的额度点使用情况
DO $$
DECLARE
  user_record RECORD;
  calculated_used_points INTEGER;
  total_fixed INTEGER := 0;
BEGIN
  RAISE NOTICE '=== 开始同步用户额度点使用情况 ===';
  
  -- 遍历所有用户
  FOR user_record IN 
    SELECT 
      p.id,
      p.phone,
      COALESCE(p.nickname, '未命名') as nickname,
      p.credit_quota_points,
      p.quota_points_used as old_used_points
    FROM profiles p
    WHERE p.credit_quota_points IS NOT NULL -- 只处理有额度点的用户
  LOOP
    -- 重新计算已使用的额度点
    calculated_used_points := recalculate_user_quota_points_used(user_record.id);
    
    -- 如果计算结果与当前值不一致，则更新
    IF user_record.old_used_points IS DISTINCT FROM calculated_used_points THEN
      UPDATE profiles
      SET quota_points_used = calculated_used_points
      WHERE id = user_record.id;
      
      total_fixed := total_fixed + 1;
      
      RAISE NOTICE '用户 % (手机: %) 额度点已使用: % → % (差值: %)',
        user_record.nickname,
        user_record.phone,
        user_record.old_used_points,
        calculated_used_points,
        calculated_used_points - user_record.old_used_points;
    END IF;
  END LOOP;
  
  RAISE NOTICE '=== 同步完成：共修复 % 个用户的额度点使用情况 ===', total_fixed;
END;
$$;

-- 3. 验证修复结果
DO $$
DECLARE
  user_record RECORD;
BEGIN
  RAISE NOTICE '=== 验证额度点使用情况 ===';
  
  FOR user_record IN 
    SELECT 
      p.phone,
      COALESCE(p.nickname, '未命名') as nickname,
      p.credit_quota_points,
      p.quota_points_used,
      COUNT(t.id) as active_tasks_count,
      COALESCE(SUM(t.quota_points_cost), 0) as should_use_points,
      (p.credit_quota_points - p.quota_points_used) as available_points
    FROM profiles p
    LEFT JOIN tasks t ON t.selected_creator_id = p.id 
      AND t.status IN ('in_progress', 'submitted')
    WHERE p.credit_quota_points IS NOT NULL
    GROUP BY p.id, p.phone, p.nickname, p.credit_quota_points, p.quota_points_used
    HAVING COUNT(t.id) > 0 OR p.quota_points_used > 0
    ORDER BY p.phone
  LOOP
    RAISE NOTICE '手机: %, 昵称: %, 总额度: %, 已用: %, 可用: %, 进行中任务: %, 应占用: %',
      user_record.phone,
      user_record.nickname,
      user_record.credit_quota_points,
      user_record.quota_points_used,
      user_record.available_points,
      user_record.active_tasks_count,
      user_record.should_use_points;
  END LOOP;
END;
$$;

-- 4. 添加注释说明
COMMENT ON COLUMN profiles.quota_points_used IS '用户已使用的额度点（申请任务时消耗，任务完成/取消/仲裁完成时返还）';
