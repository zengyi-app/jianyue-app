-- 重新计算所有用户的信用分，区分创作者和发布者角色
CREATE OR REPLACE FUNCTION recalculate_credit_scores_with_roles()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  user_record RECORD;
  v_creator_ratings_count INT;
  v_creator_good_ratings INT;
  v_creator_ontime_count INT;
  v_creator_score INT;
  v_creator_rating_rate NUMERIC;
  v_creator_ontime_rate NUMERIC;
  
  v_publisher_ratings_count INT;
  v_publisher_good_ratings INT;
  v_publisher_score INT;
  v_publisher_rating_rate NUMERIC;
  
  v_overall_score INT;
BEGIN
  -- 遍历所有有评价记录的用户
  FOR user_record IN 
    SELECT DISTINCT ratee_id as user_id
    FROM ratings
  LOOP
    -- 计算创作者信用分（被发布者评价）
    SELECT 
      COUNT(*),
      COUNT(*) FILTER (WHERE rating >= 4),
      COUNT(*) FILTER (WHERE is_ontime_delivery = true)
    INTO 
      v_creator_ratings_count,
      v_creator_good_ratings,
      v_creator_ontime_count
    FROM ratings
    WHERE ratee_id = user_record.user_id
    AND rater_role = 'publisher'; -- 发布者评价创作者
    
    -- 计算发布者信用分（被创作者评价）
    SELECT 
      COUNT(*),
      COUNT(*) FILTER (WHERE rating >= 4)
    INTO 
      v_publisher_ratings_count,
      v_publisher_good_ratings
    FROM ratings
    WHERE ratee_id = user_record.user_id
    AND rater_role = 'creator'; -- 创作者评价发布者
    
    -- 计算创作者信用分：基础分80 + 好评×2 + 按时交付×1
    IF v_creator_ratings_count > 0 THEN
      v_creator_score := 80 + (v_creator_good_ratings * 2) + v_creator_ontime_count;
      v_creator_score := LEAST(100, GREATEST(0, v_creator_score));
      v_creator_rating_rate := (v_creator_good_ratings::NUMERIC / v_creator_ratings_count * 100);
      v_creator_ontime_rate := (v_creator_ontime_count::NUMERIC / v_creator_ratings_count * 100);
    ELSE
      v_creator_score := 80;
      v_creator_rating_rate := 0;
      v_creator_ontime_rate := 0;
    END IF;
    
    -- 计算发布者信用分：基础分80 + 好评×2
    IF v_publisher_ratings_count > 0 THEN
      v_publisher_score := 80 + (v_publisher_good_ratings * 2);
      v_publisher_score := LEAST(100, GREATEST(0, v_publisher_score));
      v_publisher_rating_rate := (v_publisher_good_ratings::NUMERIC / v_publisher_ratings_count * 100);
    ELSE
      v_publisher_score := 80;
      v_publisher_rating_rate := 0;
    END IF;
    
    -- 计算综合信用分：如果两个角色都有评价，取平均值；否则取有评价的那个
    IF v_creator_ratings_count > 0 AND v_publisher_ratings_count > 0 THEN
      v_overall_score := ROUND((v_creator_score + v_publisher_score) / 2.0);
    ELSIF v_creator_ratings_count > 0 THEN
      v_overall_score := v_creator_score;
    ELSE
      v_overall_score := v_publisher_score;
    END IF;
    
    -- 更新credit_scores表
    UPDATE credit_scores
    SET 
      overall_score = v_overall_score,
      creator_score = v_creator_score,
      publisher_score = v_publisher_score,
      creator_rating_rate = v_creator_rating_rate,
      creator_ontime_rate = v_creator_ontime_rate,
      creator_completion_rate = CASE WHEN v_creator_ratings_count > 0 THEN 100.00 ELSE 0.00 END,
      publisher_rating_rate = v_publisher_rating_rate,
      publisher_completion_rate = CASE WHEN v_publisher_ratings_count > 0 THEN 100.00 ELSE 0.00 END,
      total_good_ratings = v_creator_good_ratings + v_publisher_good_ratings,
      updated_at = NOW()
    WHERE user_id = user_record.user_id;
    
    RAISE NOTICE '用户 % 信用分已更新: 创作者=%分(评价%个), 发布者=%分(评价%个), 综合=%分', 
      user_record.user_id, v_creator_score, v_creator_ratings_count, 
      v_publisher_score, v_publisher_ratings_count, v_overall_score;
  END LOOP;
  
  RAISE NOTICE '所有用户信用分重新计算完成';
END;
$$;

-- 执行批量重算
SELECT recalculate_credit_scores_with_roles();