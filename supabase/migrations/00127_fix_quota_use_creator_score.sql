-- 修复：额度点应该基于创作者信用分（creator_score）而不是综合信用分（overall_score）
-- 问题：当前系统使用 overall_score 计算额度点，导致额度点分配不正确

-- 1. 修改信用分变化时更新额度点的函数，使用 creator_score
CREATE OR REPLACE FUNCTION update_user_quota_points_on_credit_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  new_quota_points INTEGER;
BEGIN
  -- 使用创作者信用分计算额度点（而不是综合信用分）
  new_quota_points := calculate_user_quota_points(NEW.creator_score);
  
  -- 更新用户额度点
  UPDATE profiles
  SET credit_quota_points = new_quota_points
  WHERE id = NEW.user_id;
  
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION update_user_quota_points_on_credit_change IS '信用分变化时更新额度点（基于创作者信用分）';

-- 2. 修改触发器，监听 creator_score 的变化而不是 overall_score
DROP TRIGGER IF EXISTS trigger_update_quota_on_credit_change ON credit_scores;

CREATE TRIGGER trigger_update_quota_on_credit_change
AFTER UPDATE OF creator_score ON credit_scores
FOR EACH ROW
WHEN (OLD.creator_score IS DISTINCT FROM NEW.creator_score)
EXECUTE FUNCTION update_user_quota_points_on_credit_change();

COMMENT ON TRIGGER trigger_update_quota_on_credit_change ON credit_scores IS '创作者信用分变化时自动更新额度点';

-- 3. 重新计算所有用户的额度点（基于 creator_score）
DO $$
DECLARE
  user_record RECORD;
  calculated_quota INTEGER;
  total_updated INTEGER := 0;
BEGIN
  -- 遍历所有用户
  FOR user_record IN 
    SELECT p.id, p.phone, p.nickname, cs.creator_score, cs.overall_score, p.credit_quota_points as old_quota
    FROM profiles p
    LEFT JOIN credit_scores cs ON cs.user_id = p.id
  LOOP
    -- 基于创作者信用分计算额度点
    calculated_quota := calculate_user_quota_points(COALESCE(user_record.creator_score, 75));
    
    -- 更新额度点
    UPDATE profiles
    SET credit_quota_points = calculated_quota
    WHERE id = user_record.id;
    
    total_updated := total_updated + 1;
    
    -- 如果额度点发生变化，记录日志
    IF user_record.old_quota IS DISTINCT FROM calculated_quota THEN
      RAISE NOTICE '用户 % (手机: %) 额度点已更新: % → % (创作者分: %, 综合分: %)', 
        COALESCE(user_record.nickname, '未命名'), 
        user_record.phone,
        user_record.old_quota, 
        calculated_quota,
        user_record.creator_score,
        user_record.overall_score;
    END IF;
  END LOOP;
  
  RAISE NOTICE '修复完成：共更新 % 个用户的额度点', total_updated;
END;
$$;

-- 4. 更新注释说明
COMMENT ON COLUMN profiles.credit_quota_points IS '用户可用的总额度点（基于创作者信用分动态分配）';
COMMENT ON COLUMN profiles.quota_points_used IS '用户已使用的额度点（申请任务时消耗）';

-- 5. 验证修复结果（显示几个示例用户）
DO $$
DECLARE
  user_record RECORD;
BEGIN
  RAISE NOTICE '=== 额度点修复验证 ===';
  
  FOR user_record IN 
    SELECT 
      p.phone,
      COALESCE(p.nickname, '未命名') as nickname,
      cs.creator_score,
      cs.overall_score,
      p.credit_quota_points,
      p.quota_points_used,
      (p.credit_quota_points - COALESCE(p.quota_points_used, 0)) as available_points
    FROM profiles p
    LEFT JOIN credit_scores cs ON cs.user_id = p.id
    WHERE p.phone IN ('13456713456', '13881862640', '18888888888')
    ORDER BY p.phone
  LOOP
    RAISE NOTICE '手机: %, 昵称: %, 创作者分: %, 综合分: %, 总额度: %, 已用: %, 可用: %',
      user_record.phone,
      user_record.nickname,
      user_record.creator_score,
      user_record.overall_score,
      user_record.credit_quota_points,
      user_record.quota_points_used,
      user_record.available_points;
  END LOOP;
END;
$$;
