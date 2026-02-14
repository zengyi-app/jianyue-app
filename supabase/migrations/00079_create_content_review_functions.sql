-- 创建内容审核相关函数

-- 1. 获取待审核内容列表
CREATE OR REPLACE FUNCTION get_pending_reviews(
  p_content_type TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'pending',
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  content_type TEXT,
  content_id UUID,
  submitter_id UUID,
  submitter_name TEXT,
  submitter_avatar TEXT,
  status TEXT,
  content_snapshot JSONB,
  flagged_keywords TEXT[],
  review_notes TEXT,
  rejection_reason TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cr.id,
    cr.content_type,
    cr.content_id,
    cr.submitter_id,
    p.nickname as submitter_name,
    p.avatar_url as submitter_avatar,
    cr.status,
    cr.content_snapshot,
    cr.flagged_keywords,
    cr.review_notes,
    cr.rejection_reason,
    cr.reviewed_by,
    cr.reviewed_at,
    cr.created_at
  FROM content_reviews cr
  LEFT JOIN profiles p ON cr.submitter_id = p.id
  WHERE 
    (p_content_type IS NULL OR cr.content_type = p_content_type)
    AND (p_status IS NULL OR cr.status = p_status)
  ORDER BY cr.created_at ASC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 获取审核详情
CREATE OR REPLACE FUNCTION get_review_detail(p_review_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'review', (
      SELECT jsonb_build_object(
        'id', cr.id,
        'content_type', cr.content_type,
        'content_id', cr.content_id,
        'status', cr.status,
        'content_snapshot', cr.content_snapshot,
        'flagged_keywords', cr.flagged_keywords,
        'review_notes', cr.review_notes,
        'rejection_reason', cr.rejection_reason,
        'reviewed_by', cr.reviewed_by,
        'reviewed_at', cr.reviewed_at,
        'created_at', cr.created_at
      )
      FROM content_reviews cr
      WHERE cr.id = p_review_id
    ),
    'submitter', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'phone', p.phone,
        'creator_rating', p.creator_rating,
        'publisher_rating', p.publisher_rating
      )
      FROM content_reviews cr
      LEFT JOIN profiles p ON cr.submitter_id = p.id
      WHERE cr.id = p_review_id
    ),
    'related_content', (
      CASE 
        WHEN (SELECT content_type FROM content_reviews WHERE id = p_review_id) = 'task' THEN
          (SELECT jsonb_build_object(
            'id', t.id,
            'title', t.title,
            'description', t.description,
            'budget', t.budget,
            'status', t.status,
            'created_at', t.created_at
          )
          FROM content_reviews cr
          LEFT JOIN tasks t ON cr.content_id = t.id
          WHERE cr.id = p_review_id)
        WHEN (SELECT content_type FROM content_reviews WHERE id = p_review_id) = 'work' THEN
          (SELECT jsonb_build_object(
            'id', w.id,
            'task_id', w.task_id,
            'file_url', w.file_url,
            'description', w.description,
            'created_at', w.created_at
          )
          FROM content_reviews cr
          LEFT JOIN works w ON cr.content_id = w.id
          WHERE cr.id = p_review_id)
        ELSE NULL
      END
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 通过审核
CREATE OR REPLACE FUNCTION approve_content(
  p_review_id UUID,
  p_admin_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_content_type TEXT;
  v_content_id UUID;
BEGIN
  -- 获取内容类型和ID
  SELECT content_type, content_id 
  INTO v_content_type, v_content_id
  FROM content_reviews
  WHERE id = p_review_id;

  -- 更新审核状态
  UPDATE content_reviews
  SET 
    status = 'approved',
    review_notes = p_notes,
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_review_id;

  -- 根据内容类型更新相关表
  IF v_content_type = 'task' THEN
    UPDATE tasks
    SET review_status = 'approved'
    WHERE id = v_content_id;
  ELSIF v_content_type = 'work' THEN
    UPDATE works
    SET review_status = 'approved'
    WHERE id = v_content_id;
  END IF;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  SELECT 
    submitter_id,
    'content_approved',
    '内容审核通过',
    '您提交的内容已通过审核',
    jsonb_build_object(
      'review_id', p_review_id,
      'content_type', v_content_type,
      'content_id', v_content_id
    )
  FROM content_reviews
  WHERE id = p_review_id;

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
  ) VALUES (
    p_admin_id,
    'approve_content',
    'content_review',
    p_review_id,
    jsonb_build_object(
      'content_type', v_content_type,
      'content_id', v_content_id,
      'notes', p_notes
    )
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 驳回审核
CREATE OR REPLACE FUNCTION reject_content(
  p_review_id UUID,
  p_admin_id UUID,
  p_rejection_reason TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_content_type TEXT;
  v_content_id UUID;
BEGIN
  -- 获取内容类型和ID
  SELECT content_type, content_id 
  INTO v_content_type, v_content_id
  FROM content_reviews
  WHERE id = p_review_id;

  -- 更新审核状态
  UPDATE content_reviews
  SET 
    status = 'rejected',
    rejection_reason = p_rejection_reason,
    review_notes = p_notes,
    reviewed_by = p_admin_id,
    reviewed_at = NOW()
  WHERE id = p_review_id;

  -- 根据内容类型更新相关表
  IF v_content_type = 'task' THEN
    UPDATE tasks
    SET review_status = 'rejected'
    WHERE id = v_content_id;
  ELSIF v_content_type = 'work' THEN
    UPDATE works
    SET review_status = 'rejected'
    WHERE id = v_content_id;
  END IF;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  SELECT 
    submitter_id,
    'content_rejected',
    '内容审核未通过',
    CONCAT('您提交的内容未通过审核，原因：', p_rejection_reason),
    jsonb_build_object(
      'review_id', p_review_id,
      'content_type', v_content_type,
      'content_id', v_content_id,
      'rejection_reason', p_rejection_reason
    )
  FROM content_reviews
  WHERE id = p_review_id;

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
  ) VALUES (
    p_admin_id,
    'reject_content',
    'content_review',
    p_review_id,
    jsonb_build_object(
      'content_type', v_content_type,
      'content_id', v_content_id,
      'rejection_reason', p_rejection_reason,
      'notes', p_notes
    )
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 获取审核统计
CREATE OR REPLACE FUNCTION get_review_stats()
RETURNS JSONB AS $$
BEGIN
  RETURN jsonb_build_object(
    'pending_count', (
      SELECT COUNT(*) FROM content_reviews WHERE status = 'pending'
    ),
    'today_reviewed', (
      SELECT COUNT(*) 
      FROM content_reviews 
      WHERE status IN ('approved', 'rejected')
        AND reviewed_at >= CURRENT_DATE
    ),
    'today_approved', (
      SELECT COUNT(*) 
      FROM content_reviews 
      WHERE status = 'approved'
        AND reviewed_at >= CURRENT_DATE
    ),
    'today_rejected', (
      SELECT COUNT(*) 
      FROM content_reviews 
      WHERE status = 'rejected'
        AND reviewed_at >= CURRENT_DATE
    ),
    'approval_rate', (
      SELECT CASE 
        WHEN COUNT(*) FILTER (WHERE status IN ('approved', 'rejected')) > 0
        THEN ROUND(
          COUNT(*) FILTER (WHERE status = 'approved')::NUMERIC / 
          COUNT(*) FILTER (WHERE status IN ('approved', 'rejected'))::NUMERIC * 100,
          2
        )
        ELSE 0
      END
      FROM content_reviews
      WHERE reviewed_at >= CURRENT_DATE
    ),
    'by_type', (
      SELECT jsonb_object_agg(
        content_type,
        jsonb_build_object(
          'pending', COUNT(*) FILTER (WHERE status = 'pending'),
          'approved', COUNT(*) FILTER (WHERE status = 'approved'),
          'rejected', COUNT(*) FILTER (WHERE status = 'rejected')
        )
      )
      FROM content_reviews
      GROUP BY content_type
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_pending_reviews IS '获取待审核内容列表';
COMMENT ON FUNCTION get_review_detail IS '获取审核详情';
COMMENT ON FUNCTION approve_content IS '通过审核';
COMMENT ON FUNCTION reject_content IS '驳回审核';
COMMENT ON FUNCTION get_review_stats IS '获取审核统计';