-- 修复 get_review_stats 函数的嵌套聚合错误

DROP FUNCTION IF EXISTS get_review_stats();

CREATE OR REPLACE FUNCTION get_review_stats()
RETURNS JSONB AS $$
DECLARE
  v_pending_count INTEGER;
  v_today_reviewed INTEGER;
  v_today_approved INTEGER;
  v_today_rejected INTEGER;
  v_approval_rate NUMERIC;
  v_by_type JSONB;
BEGIN
  -- 获取待审核数量
  SELECT COUNT(*) INTO v_pending_count
  FROM content_reviews 
  WHERE status = 'pending';

  -- 获取今日已审核数量
  SELECT COUNT(*) INTO v_today_reviewed
  FROM content_reviews 
  WHERE status IN ('approved', 'rejected')
    AND reviewed_at >= CURRENT_DATE;

  -- 获取今日通过数量
  SELECT COUNT(*) INTO v_today_approved
  FROM content_reviews 
  WHERE status = 'approved'
    AND reviewed_at >= CURRENT_DATE;

  -- 获取今日驳回数量
  SELECT COUNT(*) INTO v_today_rejected
  FROM content_reviews 
  WHERE status = 'rejected'
    AND reviewed_at >= CURRENT_DATE;

  -- 计算通过率
  SELECT CASE 
    WHEN COUNT(*) FILTER (WHERE status IN ('approved', 'rejected')) > 0
    THEN ROUND(
      COUNT(*) FILTER (WHERE status = 'approved')::NUMERIC / 
      COUNT(*) FILTER (WHERE status IN ('approved', 'rejected'))::NUMERIC * 100,
      2
    )
    ELSE 0
  END INTO v_approval_rate
  FROM content_reviews
  WHERE reviewed_at >= CURRENT_DATE;

  -- 按类型统计
  SELECT jsonb_object_agg(
    content_type,
    jsonb_build_object(
      'pending', pending_count,
      'approved', approved_count,
      'rejected', rejected_count
    )
  ) INTO v_by_type
  FROM (
    SELECT 
      content_type,
      COUNT(*) FILTER (WHERE status = 'pending') as pending_count,
      COUNT(*) FILTER (WHERE status = 'approved') as approved_count,
      COUNT(*) FILTER (WHERE status = 'rejected') as rejected_count
    FROM content_reviews
    GROUP BY content_type
  ) stats;

  -- 构建返回结果
  RETURN jsonb_build_object(
    'pending_count', v_pending_count,
    'today_reviewed', v_today_reviewed,
    'today_approved', v_today_approved,
    'today_rejected', v_today_rejected,
    'approval_rate', v_approval_rate,
    'by_type', COALESCE(v_by_type, '{}'::jsonb)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_review_stats IS '获取审核统计（修复嵌套聚合错误）';