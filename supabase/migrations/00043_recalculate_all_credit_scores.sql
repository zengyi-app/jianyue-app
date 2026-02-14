-- 创建批量重算信用分的函数
CREATE OR REPLACE FUNCTION recalculate_all_credit_scores()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  user_record RECORD;
  good_ratings_count INT;
  total_ratings_count INT;
  ontime_deliveries_count INT;
  new_score INT;
BEGIN
  -- 遍历所有有评价记录的用户
  FOR user_record IN 
    SELECT DISTINCT ratee_id as user_id
    FROM ratings
  LOOP
    -- 统计该用户收到的好评数（4-5星）
    SELECT COUNT(*)
    INTO good_ratings_count
    FROM ratings
    WHERE ratee_id = user_record.user_id
      AND rating >= 4;
    
    -- 统计该用户收到的总评价数
    SELECT COUNT(*)
    INTO total_ratings_count
    FROM ratings
    WHERE ratee_id = user_record.user_id;
    
    -- 统计按时交付次数
    SELECT COUNT(*)
    INTO ontime_deliveries_count
    FROM ratings
    WHERE ratee_id = user_record.user_id
      AND is_ontime_delivery = true;
    
    -- 计算新的信用分
    -- 基础分80 + 每个好评+2分 + 每个按时交付+1分
    new_score := 80 + (good_ratings_count * 2) + (ontime_deliveries_count * 1);
    
    -- 限制在0-100之间
    new_score := GREATEST(0, LEAST(100, new_score));
    
    -- 更新信用分
    UPDATE credit_scores
    SET 
      overall_score = new_score,
      creator_score = new_score,
      publisher_score = new_score,
      total_good_ratings = good_ratings_count,
      updated_at = NOW()
    WHERE user_id = user_record.user_id;
    
    RAISE NOTICE '用户 % 信用分已更新: % (好评: %, 按时: %)', 
      user_record.user_id, new_score, good_ratings_count, ontime_deliveries_count;
  END LOOP;
END;
$$;

-- 执行批量重算
SELECT recalculate_all_credit_scores();