-- 修复：额度点系统只针对创作者，不针对发布者
-- 问题：当前系统对所有用户都分配额度点，但额度点应该只限制创作者接单

-- 1. 修改信用分变化时更新额度点的函数，只对创作者角色更新
CREATE OR REPLACE FUNCTION update_user_quota_points_on_credit_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  new_quota_points INTEGER;
  user_role TEXT;
BEGIN
  -- 获取用户角色
  SELECT role INTO user_role
  FROM profiles
  WHERE id = NEW.user_id;
  
  -- 只对创作者更新额度点
  IF user_role = 'creator' OR user_role = 'both' THEN
    -- 计算新的额度点
    new_quota_points := calculate_user_quota_points(NEW.overall_score);
    
    -- 更新用户额度点
    UPDATE profiles
    SET credit_quota_points = new_quota_points
    WHERE id = NEW.user_id;
  END IF;
  
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION update_user_quota_points_on_credit_change IS '信用分变化时更新额度点（仅创作者）';

-- 2. 重新计算所有用户的额度点（只给创作者分配）
DO $$
DECLARE
  user_record RECORD;
  calculated_quota INTEGER;
BEGIN
  -- 遍历所有用户
  FOR user_record IN 
    SELECT p.id, p.role, cs.overall_score
    FROM profiles p
    LEFT JOIN credit_scores cs ON cs.user_id = p.id
  LOOP
    -- 如果是创作者或双重角色
    IF user_record.role = 'creator' OR user_record.role = 'both' THEN
      -- 计算额度点
      calculated_quota := calculate_user_quota_points(COALESCE(user_record.overall_score, 75));
      
      -- 更新额度点
      UPDATE profiles
      SET credit_quota_points = calculated_quota
      WHERE id = user_record.id;
      
      RAISE NOTICE '用户 % (角色: %) 额度点已更新为: %', user_record.id, user_record.role, calculated_quota;
    ELSE
      -- 如果是纯发布者，清空额度点（设为 NULL）
      UPDATE profiles
      SET credit_quota_points = NULL,
          quota_points_used = NULL
      WHERE id = user_record.id;
      
      RAISE NOTICE '用户 % (角色: %) 额度点已清空（发布者不需要额度点）', user_record.id, user_record.role;
    END IF;
  END LOOP;
END;
$$;

-- 3. 添加注释说明
COMMENT ON COLUMN profiles.credit_quota_points IS '用户可用的总额度点（仅创作者，基于信用分动态分配）';
COMMENT ON COLUMN profiles.quota_points_used IS '用户已使用的额度点（仅创作者）';

-- 4. 验证修复结果
DO $$
DECLARE
  creator_count INTEGER;
  publisher_count INTEGER;
BEGIN
  -- 统计创作者数量
  SELECT COUNT(*) INTO creator_count
  FROM profiles
  WHERE (role = 'creator' OR role = 'both') AND credit_quota_points IS NOT NULL;
  
  -- 统计纯发布者数量
  SELECT COUNT(*) INTO publisher_count
  FROM profiles
  WHERE role = 'publisher' AND credit_quota_points IS NULL;
  
  RAISE NOTICE '修复完成：% 个创作者已分配额度点，% 个纯发布者已清空额度点', creator_count, publisher_count;
END;
$$;
