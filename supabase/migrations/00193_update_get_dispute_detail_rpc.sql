CREATE OR REPLACE FUNCTION get_dispute_detail(p_dispute_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
        'initiated_by', d.initiator_role,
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
        'credit_score', COALESCE(cs.publisher_score + cs.publisher_adjustment, 80),
        'total_tasks', COALESCE(cs.total_tasks_published, 0),
        'completion_rate', COALESCE(cs.publisher_completion_rate, 0)
      )
      FROM disputes d
      JOIN profiles p ON d.publisher_id = p.id
      LEFT JOIN credit_scores cs ON p.id = cs.user_id
      WHERE d.id = p_dispute_id
    ),
    'creator', (
      SELECT jsonb_build_object(
        'id', p.id,
        'phone', p.phone,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'credit_score', COALESCE(cs.creator_score + cs.creator_adjustment, 80),
        'total_tasks', COALESCE(cs.total_tasks_completed, 0),
        'completion_rate', COALESCE(cs.creator_completion_rate, 0),
        'ontime_rate', COALESCE(cs.creator_ontime_rate, 0)
      )
      FROM disputes d
      JOIN profiles p ON d.creator_id = p.id
      LEFT JOIN credit_scores cs ON p.id = cs.user_id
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
$$;