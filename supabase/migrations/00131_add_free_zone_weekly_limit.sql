-- 创建函数：检查用户在免费专区的每周发布限制
-- 限制：每个用户每周最多在免费专区发布2条任务

CREATE OR REPLACE FUNCTION check_free_zone_weekly_limit(user_id UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  week_start TIMESTAMP;
  week_end TIMESTAMP;
  published_count INTEGER;
  weekly_limit INTEGER := 2;
  can_publish BOOLEAN;
BEGIN
  -- 计算本周的起始和结束时间（周一00:00:00 到 周日23:59:59）
  week_start := date_trunc('week', CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai');
  week_end := week_start + INTERVAL '7 days' - INTERVAL '1 second';
  
  -- 统计用户本周在免费专区已发布的任务数量
  SELECT COUNT(*)
  INTO published_count
  FROM tasks
  WHERE publisher_id = user_id
    AND zone_type = 'free'
    AND created_at >= week_start
    AND created_at <= week_end
    AND status != 'cancelled'; -- 不统计已取消的任务
  
  -- 判断是否可以继续发布
  can_publish := published_count < weekly_limit;
  
  -- 返回 JSON 格式的结果
  RETURN json_build_object(
    'can_publish', can_publish,
    'published_count', published_count,
    'weekly_limit', weekly_limit,
    'week_start', week_start,
    'week_end', week_end
  );
END;
$$;

COMMENT ON FUNCTION check_free_zone_weekly_limit IS '检查用户在免费专区的每周发布限制（每周最多2条任务）';

-- 测试函数
DO $$
DECLARE
  test_result JSON;
BEGIN
  -- 使用一个测试用户ID（实际使用时会传入真实用户ID）
  -- test_result := check_free_zone_weekly_limit('00000000-0000-0000-0000-000000000000');
  
  RAISE NOTICE '=== 免费专区每周发布限制函数创建成功 ===';
  RAISE NOTICE '限制规则：每个用户每周最多在免费专区发布2条任务';
  RAISE NOTICE '统计周期：周一00:00:00 到 周日23:59:59';
  RAISE NOTICE '不统计已取消的任务';
END;
$$;
