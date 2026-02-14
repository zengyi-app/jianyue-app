-- 先删除有参数冲突的函数
DROP FUNCTION IF EXISTS public.create_task_dispute(uuid, uuid, text, text, text, text[]);
DROP FUNCTION IF EXISTS public.get_admin_dashboard_stats(uuid);
DROP FUNCTION IF EXISTS public.get_top_creators(text, integer);

-- 1. 重新创建 create_task_dispute
CREATE OR REPLACE FUNCTION public.create_task_dispute(
  p_task_id uuid,
  p_user_id uuid,
  p_dispute_type text,
  p_claim text,
  p_dispute_stage text,
  p_evidence_urls text[] DEFAULT NULL::text[]
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_task RECORD;
  v_publisher RECORD;
  v_creator RECORD;
  v_escrow RECORD;
  v_payment_order RECORD;
  v_initiator_role TEXT;
  v_context_data JSONB;
  v_dispute_id UUID;
  v_existing_dispute RECORD;
BEGIN
  -- 获取任务信息
  SELECT * INTO v_task FROM tasks WHERE id = p_task_id;
  IF NOT FOUND THEN RAISE EXCEPTION '任务不存在'; END IF;

  -- 验证参与方
  IF v_task.publisher_id != p_user_id AND v_task.selected_creator_id != p_user_id THEN
    RAISE EXCEPTION '您不是该任务的参与方，无法申请仲裁';
  END IF;

  -- 角色识别
  IF v_task.publisher_id = p_user_id THEN v_initiator_role := 'publisher'; ELSE v_initiator_role := 'creator'; END IF;

  -- 状态检查
  IF v_task.status NOT IN ('in_progress', 'submitted') THEN
    RAISE EXCEPTION '当前任务状态不允许申请仲裁';
  END IF;

  -- 现有仲裁检查
  SELECT id, initiator_role, created_at INTO v_existing_dispute 
  FROM disputes WHERE task_id = p_task_id AND status IN ('pending', 'in_communication', 'awaiting_decision') LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '该任务已有仲裁申请正在处理中'; END IF;

  -- 获取发布者信息
  SELECT id, nickname, avatar_url, 
    COALESCE((SELECT publisher_score::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 0) as publisher_rating,
    (SELECT COUNT(*) FROM tasks WHERE publisher_id = v_task.publisher_id AND status = 'completed') AS completed_tasks
  INTO v_publisher FROM profiles p WHERE id = v_task.publisher_id;

  -- 获取创作者信息
  SELECT id, nickname, avatar_url, 
    COALESCE((SELECT creator_score::NUMERIC / 20.0 FROM credit_scores WHERE user_id = p.id), 0) as creator_rating,
    (SELECT COUNT(*) FROM tasks WHERE selected_creator_id = v_task.selected_creator_id AND status = 'completed') AS completed_tasks
  INTO v_creator FROM profiles p WHERE id = v_task.selected_creator_id;

  -- 获取担保和订单
  SELECT * INTO v_escrow FROM escrow_records WHERE task_id = p_task_id ORDER BY created_at DESC LIMIT 1;
  SELECT * INTO v_payment_order FROM payment_orders WHERE task_id = p_task_id AND order_type = 'deposit' ORDER BY created_at DESC LIMIT 1;

  -- 构建上下文
  v_context_data := jsonb_build_object(
    'task', jsonb_build_object('id', v_task.id, 'title', v_task.title, 'description', v_task.description, 'budget', v_task.budget, 'zone_type', v_task.zone_type, 'deadline', v_task.deadline, 'status', v_task.status, 'created_at', v_task.created_at),
    'publisher', jsonb_build_object('id', v_publisher.id, 'nickname', v_publisher.nickname, 'avatar_url', v_publisher.avatar_url, 'rating', v_publisher.publisher_rating, 'completed_tasks', v_publisher.completed_tasks),
    'creator', jsonb_build_object('id', v_creator.id, 'nickname', v_creator.nickname, 'avatar_url', v_creator.avatar_url, 'rating', v_creator.creator_rating, 'completed_tasks', v_creator.completed_tasks)
  );

  -- 插入仲裁
  INSERT INTO disputes (task_id, publisher_id, creator_id, dispute_type, amount, status, priority, publisher_claim, evidence_urls, initiator_role, dispute_stage, context_data)
  VALUES (p_task_id, v_task.publisher_id, v_task.selected_creator_id, p_dispute_type, v_task.budget, 'pending', 'normal', p_claim, p_evidence_urls, v_initiator_role, p_dispute_stage, v_context_data)
  RETURNING id INTO v_dispute_id;

  RETURN v_dispute_id;
END;
$function$;

-- 2. 重新创建 get_admin_dashboard_stats
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats(p_admin_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_stats JSONB;
BEGIN
  IF NOT check_is_admin(p_admin_id) THEN RAISE EXCEPTION '无权限访问：非管理员用户'; END IF;

  SELECT jsonb_build_object(
    'today', jsonb_build_object(
      'new_tasks', (SELECT COUNT(*) FROM tasks WHERE created_at >= DATE_TRUNC('day', NOW())), 
      'completed_tasks', (SELECT COUNT(*) FROM tasks WHERE status = 'completed' AND updated_at >= DATE_TRUNC('day', NOW())),
      'new_users', (SELECT COUNT(*) FROM profiles WHERE created_at >= DATE_TRUNC('day', NOW()))
    ),
    'users', jsonb_build_object(
      'total_users', (SELECT COUNT(*) FROM profiles),
      'high_credit_creators', (SELECT COUNT(*) FROM credit_scores WHERE creator_score >= 80)
    ),
    'tasks', jsonb_build_object(
      'total_tasks', (SELECT COUNT(*) FROM tasks),
      'published_tasks', (SELECT COUNT(*) FROM tasks WHERE status = 'published'),
      'completed_tasks', (SELECT COUNT(*) FROM tasks WHERE status = 'completed')
    )
  ) INTO v_stats;

  RETURN v_stats;
END;
$function$;

-- 3. 重新创建 get_top_creators
CREATE OR REPLACE FUNCTION public.get_top_creators(p_metric text DEFAULT 'creator_rating'::text, p_limit integer DEFAULT 5)
 RETURNS TABLE(id uuid, nickname text, avatar_url text, credit_score_calc numeric, completed_count integer, completion_rate numeric, avg_rating numeric, total_earnings numeric)
 LANGUAGE plpgsql
AS $function$
BEGIN
  RETURN QUERY
  WITH creator_stats AS (
    SELECT 
      p.id, p.nickname, p.avatar_url,
      COALESCE(cs.creator_score, 0) as credit_score_calc,
      p.creator_total_tasks as completed_count,
      COALESCE(p.creator_completion_rate, 0) as completion_rate,
      COALESCE(cs.creator_score::NUMERIC / 20.0, 0) as avg_rating,
      COALESCE(SUM(sl.final_amount), 0) as total_earnings
    FROM profiles p
    LEFT JOIN credit_scores cs ON p.id = cs.user_id
    LEFT JOIN settlement_logs sl ON sl.recipient_id = p.id
    WHERE p.creator_total_tasks > 0
    GROUP BY p.id, p.nickname, p.avatar_url, cs.creator_score, p.creator_completion_rate, p.creator_total_tasks
  )
  SELECT cs.id, cs.nickname, cs.avatar_url, cs.credit_score_calc::NUMERIC, cs.completed_count::INTEGER, cs.completion_rate, cs.avg_rating, cs.total_earnings
  FROM creator_stats cs
  ORDER BY 
    CASE WHEN p_metric = 'creator_rating' THEN cs.avg_rating ELSE cs.avg_rating END DESC
  LIMIT p_limit;
END;
$function$;
