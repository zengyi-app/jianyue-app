
-- 修复 get_dispute_detail 函数中的字段名错误
-- sender_role 应该是 sender_type

DROP FUNCTION IF EXISTS get_dispute_detail(UUID);

CREATE OR REPLACE FUNCTION get_dispute_detail(p_dispute_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'dispute', (
      SELECT jsonb_build_object(
        'id', d.id,
        'task_id', d.task_id,
        'dispute_type', d.dispute_type,
        'amount', d.amount,
        'status', d.status,
        'priority', d.priority,
        'publisher_claim', d.publisher_claim,
        'creator_response', d.creator_response,
        'evidence_urls', d.evidence_urls,
        'decision', d.decision,
        'decision_reason', d.decision_reason,
        'refund_amount', d.refund_amount,
        'payout_amount', d.payout_amount,
        'created_at', d.created_at,
        'resolved_at', d.resolved_at,
        'initiator_role', d.initiator_role,
        'dispute_stage', d.dispute_stage
      )
      FROM disputes d
      WHERE d.id = p_dispute_id
    ),
    'task', (
      SELECT jsonb_build_object(
        'id', t.id,
        'task_number', t.task_number,
        'title', t.title,
        'description', t.description,
        'budget', t.budget,
        'deadline', t.deadline,
        'zone_type', t.zone_type,
        'tags', t.tags,
        'status', t.status,
        'reference_videos', t.reference_videos,
        'reference_links', t.reference_links,
        'expected_completion_hours', t.expected_completion_hours,
        'work_submitted_at', t.work_submitted_at,
        'completed_at', t.completed_at
      )
      FROM disputes d
      JOIN tasks t ON d.task_id = t.id
      WHERE d.id = p_dispute_id
    ),
    'publisher', (
      SELECT jsonb_build_object(
        'id', p.id,
        'phone', p.phone,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'publisher_rating', COALESCE(p.publisher_rating::NUMERIC, 0),
        'publisher_total_tasks', COALESCE(p.publisher_total_tasks, 0),
        'publisher_completion_rate', COALESCE(p.publisher_completion_rate::NUMERIC, 0)
      )
      FROM disputes d
      JOIN profiles p ON d.publisher_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'creator', (
      SELECT jsonb_build_object(
        'id', p.id,
        'phone', p.phone,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'creator_rating', COALESCE(p.creator_rating::NUMERIC, 0),
        'creator_total_tasks', COALESCE(p.creator_total_tasks, 0),
        'creator_completion_rate', COALESCE(p.creator_completion_rate::NUMERIC, 0)
      )
      FROM disputes d
      JOIN profiles p ON d.creator_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'messages', (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'sender_id', m.sender_id,
          'sender_type', m.sender_type,
          'message', m.message,
          'attachments', m.attachments,
          'created_at', m.created_at
        ) ORDER BY m.created_at ASC
      ), '[]'::jsonb)
      FROM dispute_messages m
      WHERE m.dispute_id = p_dispute_id
    )
  ) INTO v_result
  FROM disputes d
  WHERE d.id = p_dispute_id;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_dispute_detail IS '获取纠纷详情，包含任务编号（task_number）字段，修复 sender_type 字段名';
