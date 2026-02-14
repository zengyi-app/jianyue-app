
-- 修复 get_dispute_detail 函数中的字段名错误
-- 1. t.requirements 不存在，移除
-- 2. p.credit_score 不存在，改为 creator_rating / publisher_rating
-- 3. t.creator_id 不存在，改为 t.selected_creator_id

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
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'publisher_rating', p.publisher_rating,
        'total_published', p.publisher_total_tasks,
        'completion_rate', p.publisher_completion_rate
      )
      FROM disputes d
      JOIN profiles p ON d.publisher_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'creator', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'avatar_url', p.avatar_url,
        'creator_rating', p.creator_rating,
        'total_completed', p.creator_total_tasks,
        'completion_rate', p.creator_completion_rate
      )
      FROM disputes d
      JOIN profiles p ON d.creator_id = p.id
      WHERE d.id = p_dispute_id
    ),
    'messages', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'id', dm.id,
            'sender_type', dm.sender_type,
            'message', dm.message,
            'attachments', dm.attachments,
            'is_internal', dm.is_internal,
            'created_at', dm.created_at
          )
          ORDER BY dm.created_at
        ),
        '[]'::jsonb
      )
      FROM dispute_messages dm
      WHERE dm.dispute_id = p_dispute_id
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加函数注释
COMMENT ON FUNCTION get_dispute_detail(UUID) IS '获取纠纷详情，包含任务、发布者、创作者和沟通记录信息（已修复所有字段名）';
