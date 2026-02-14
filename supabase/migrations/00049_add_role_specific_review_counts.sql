
-- 添加角色独立的好评统计字段
ALTER TABLE credit_scores
ADD COLUMN IF NOT EXISTS creator_good_reviews INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS creator_bad_reviews INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS publisher_good_reviews INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS publisher_bad_reviews INTEGER DEFAULT 0;

-- 添加注释说明
COMMENT ON COLUMN credit_scores.creator_good_reviews IS '创作者获得的好评数（4-5星，来自发布者的评价）';
COMMENT ON COLUMN credit_scores.creator_bad_reviews IS '创作者获得的差评数（1-2星，来自发布者的评价）';
COMMENT ON COLUMN credit_scores.publisher_good_reviews IS '发布者获得的好评数（4-5星，来自创作者的评价）';
COMMENT ON COLUMN credit_scores.publisher_bad_reviews IS '发布者获得的差评数（1-2星，来自创作者的评价）';

-- 创建函数：根据评价数据更新角色独立的好评统计
CREATE OR REPLACE FUNCTION update_role_specific_reviews(target_user_id UUID)
RETURNS void AS $$
DECLARE
  creator_good_count INTEGER;
  creator_bad_count INTEGER;
  publisher_good_count INTEGER;
  publisher_bad_count INTEGER;
BEGIN
  -- 统计创作者获得的好评（发布者评价创作者）
  SELECT 
    COUNT(*) FILTER (WHERE rating >= 4),
    COUNT(*) FILTER (WHERE rating <= 2)
  INTO creator_good_count, creator_bad_count
  FROM ratings
  WHERE ratee_id = target_user_id
    AND rater_role = 'publisher';
  
  -- 统计发布者获得的好评（创作者评价发布者）
  SELECT 
    COUNT(*) FILTER (WHERE rating >= 4),
    COUNT(*) FILTER (WHERE rating <= 2)
  INTO publisher_good_count, publisher_bad_count
  FROM ratings
  WHERE ratee_id = target_user_id
    AND rater_role = 'creator';
  
  -- 更新credit_scores表
  UPDATE credit_scores
  SET 
    creator_good_reviews = COALESCE(creator_good_count, 0),
    creator_bad_reviews = COALESCE(creator_bad_count, 0),
    publisher_good_reviews = COALESCE(publisher_good_count, 0),
    publisher_bad_reviews = COALESCE(publisher_bad_count, 0),
    updated_at = NOW()
  WHERE user_id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 创建触发器函数：当评价创建或更新时，更新被评价者的好评统计
CREATE OR REPLACE FUNCTION trigger_update_role_reviews_on_rating()
RETURNS TRIGGER AS $$
BEGIN
  -- 更新被评价者的好评统计
  PERFORM update_role_specific_reviews(NEW.ratee_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 创建触发器：评价创建或更新时自动更新好评统计
DROP TRIGGER IF EXISTS update_role_reviews_on_rating ON ratings;
CREATE TRIGGER update_role_reviews_on_rating
  AFTER INSERT OR UPDATE ON ratings
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_role_reviews_on_rating();

-- 批量修复所有现有用户的好评统计
DO $$
DECLARE
  user_record RECORD;
BEGIN
  FOR user_record IN SELECT DISTINCT user_id FROM credit_scores
  LOOP
    PERFORM update_role_specific_reviews(user_record.user_id);
  END LOOP;
END $$;
