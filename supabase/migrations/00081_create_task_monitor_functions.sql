-- 创建任务监控相关函数

-- 1. 获取任务列表（支持筛选和搜索）
CREATE OR REPLACE FUNCTION get_tasks_list(
  p_status TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  budget NUMERIC,
  status TEXT,
  payment_status TEXT,
  publisher_id UUID,
  publisher_name TEXT,
  publisher_phone TEXT,
  selected_creator_id UUID,
  creator_name TEXT,
  creator_phone TEXT,
  applicants_count INTEGER,
  deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  is_abnormal BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.title,
    t.description,
    t.budget,
    t.status,
    t.payment_status,
    t.publisher_id,
    p1.nickname as publisher_name,
    p1.phone as publisher_phone,
    t.selected_creator_id,
    p2.nickname as creator_name,
    p2.phone as creator_phone,
    (SELECT COUNT(*)::INTEGER FROM task_applications ta WHERE ta.task_id = t.id) as applicants_count,
    t.deadline,
    t.created_at,
    t.updated_at,
    -- 判断是否异常：超时未完成、长期停滞
    CASE 
      WHEN t.status IN ('in_progress', 'submitted') AND t.deadline < NOW() THEN true
      WHEN t.status = 'published' AND t.created_at < NOW() - INTERVAL '7 days' THEN true
      ELSE false
    END as is_abnormal
  FROM tasks t
  LEFT JOIN profiles p1 ON t.publisher_id = p1.id
  LEFT JOIN profiles p2 ON t.selected_creator_id = p2.id
  WHERE 
    (p_status IS NULL OR t.status = p_status)
    AND (p_search IS NULL OR 
         t.title ILIKE '%' || p_search || '%' OR 
         t.description ILIKE '%' || p_search || '%' OR
         p1.nickname ILIKE '%' || p_search || '%' OR
         p1.phone ILIKE '%' || p_search || '%' OR
         p2.nickname ILIKE '%' || p_search || '%' OR
         p2.phone ILIKE '%' || p_search || '%')
    AND (p_start_date IS NULL OR t.created_at >= p_start_date)
    AND (p_end_date IS NULL OR t.created_at <= p_end_date)
  ORDER BY t.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. 获取任务监控详情
CREATE OR REPLACE FUNCTION get_task_monitor_detail(p_task_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'task', (
      SELECT jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'description', t.description,
        'budget', t.budget,
        'status', t.status,
        'payment_status', t.payment_status,
        'video_type', t.video_type,
        'deadline', t.deadline,
        'created_at', t.created_at,
        'updated_at', t.updated_at,
        'completed_at', t.completed_at,
        'cancelled_at', t.cancelled_at,
        'cancel_reason', t.cancel_reason
      )
      FROM tasks t
      WHERE t.id = p_task_id
    ),
    'publisher', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'phone', p.phone,
        'avatar_url', p.avatar_url,
        'publisher_rating', p.publisher_rating,
        'publisher_total_tasks', p.publisher_total_tasks
      )
      FROM tasks t
      LEFT JOIN profiles p ON t.publisher_id = p.id
      WHERE t.id = p_task_id
    ),
    'creator', (
      SELECT jsonb_build_object(
        'id', p.id,
        'nickname', p.nickname,
        'phone', p.phone,
        'avatar_url', p.avatar_url,
        'creator_rating', p.creator_rating,
        'creator_total_tasks', p.creator_total_tasks
      )
      FROM tasks t
      LEFT JOIN profiles p ON t.selected_creator_id = p.id
      WHERE t.id = p_task_id AND t.selected_creator_id IS NOT NULL
    ),
    'applicants', (
      SELECT jsonb_agg(applicant_data)
      FROM (
        SELECT jsonb_build_object(
          'id', ta.id,
          'creator_id', ta.creator_id,
          'creator_name', p.nickname,
          'creator_phone', p.phone,
          'status', ta.status,
          'introduction', ta.introduction,
          'created_at', ta.created_at
        ) as applicant_data
        FROM task_applications ta
        LEFT JOIN profiles p ON ta.creator_id = p.id
        WHERE ta.task_id = p_task_id
        ORDER BY ta.created_at ASC
      ) applicants_list
    ),
    'payment_order', (
      SELECT jsonb_build_object(
        'id', po.id,
        'order_no', po.order_no,
        'amount', po.amount,
        'commission', po.commission,
        'actual_amount', po.actual_amount,
        'status', po.status,
        'created_at', po.created_at,
        'completed_at', po.completed_at
      )
      FROM payment_orders po
      WHERE po.task_id = p_task_id
      ORDER BY po.created_at DESC
      LIMIT 1
    ),
    'works', (
      SELECT jsonb_agg(work_data)
      FROM (
        SELECT jsonb_build_object(
          'id', w.id,
          'file_url', w.file_url,
          'description', w.description,
          'version', w.version,
          'review_status', w.review_status,
          'created_at', w.created_at
        ) as work_data
        FROM works w
        WHERE w.task_id = p_task_id
        ORDER BY w.created_at DESC
      ) works_list
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. 获取异常任务列表
CREATE OR REPLACE FUNCTION get_abnormal_tasks(
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  status TEXT,
  publisher_name TEXT,
  creator_name TEXT,
  deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  abnormal_reason TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.title,
    t.status,
    p1.nickname as publisher_name,
    p2.nickname as creator_name,
    t.deadline,
    t.created_at,
    CASE 
      WHEN t.status IN ('in_progress', 'submitted') AND t.deadline < NOW() 
        THEN '任务已超时'
      WHEN t.status = 'published' AND t.created_at < NOW() - INTERVAL '7 days' 
        THEN '发布超过7天无人接取'
      WHEN t.status = 'in_progress' AND t.updated_at < NOW() - INTERVAL '3 days'
        THEN '进行中超过3天无更新'
      ELSE '其他异常'
    END as abnormal_reason
  FROM tasks t
  LEFT JOIN profiles p1 ON t.publisher_id = p1.id
  LEFT JOIN profiles p2 ON t.selected_creator_id = p2.id
  WHERE 
    (t.status IN ('in_progress', 'submitted') AND t.deadline < NOW()) OR
    (t.status = 'published' AND t.created_at < NOW() - INTERVAL '7 days') OR
    (t.status = 'in_progress' AND t.updated_at < NOW() - INTERVAL '3 days')
  ORDER BY t.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. 获取支付订单列表
CREATE OR REPLACE FUNCTION get_payment_orders_list(
  p_order_type TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  order_no TEXT,
  task_id UUID,
  task_title TEXT,
  payer_id UUID,
  payer_name TEXT,
  payee_id UUID,
  payee_name TEXT,
  amount NUMERIC,
  commission NUMERIC,
  actual_amount NUMERIC,
  order_type TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    po.id,
    po.order_no,
    po.task_id,
    t.title as task_title,
    po.payer_id,
    p1.nickname as payer_name,
    po.payee_id,
    p2.nickname as payee_name,
    po.amount,
    po.commission,
    po.actual_amount,
    po.order_type,
    po.status,
    po.created_at,
    po.completed_at
  FROM payment_orders po
  LEFT JOIN tasks t ON po.task_id = t.id
  LEFT JOIN profiles p1 ON po.payer_id = p1.id
  LEFT JOIN profiles p2 ON po.payee_id = p2.id
  WHERE 
    (p_order_type IS NULL OR po.order_type = p_order_type)
    AND (p_status IS NULL OR po.status = p_status)
  ORDER BY po.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. 强制取消任务
CREATE OR REPLACE FUNCTION force_cancel_task(
  p_task_id UUID,
  p_admin_id UUID,
  p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
  v_task_status TEXT;
  v_publisher_id UUID;
BEGIN
  -- 获取任务状态和发布者ID
  SELECT status, publisher_id 
  INTO v_task_status, v_publisher_id
  FROM tasks
  WHERE id = p_task_id;

  IF v_task_status IS NULL THEN
    RAISE EXCEPTION '任务不存在';
  END IF;

  IF v_task_status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION '任务已完成或已取消，无法强制取消';
  END IF;

  -- 更新任务状态
  UPDATE tasks
  SET 
    status = 'cancelled',
    cancel_reason = CONCAT('管理员强制取消：', p_reason),
    cancelled_at = NOW(),
    updated_at = NOW()
  WHERE id = p_task_id;

  -- 处理退款（如果有支付）
  UPDATE payment_orders
  SET 
    status = 'refunded',
    completed_at = NOW()
  WHERE task_id = p_task_id 
    AND status = 'frozen';

  -- 解冻资金
  UPDATE virtual_accounts
  SET 
    frozen_amount = frozen_amount - (
      SELECT COALESCE(amount, 0) 
      FROM payment_orders 
      WHERE task_id = p_task_id AND status = 'refunded'
      LIMIT 1
    ),
    balance = balance + (
      SELECT COALESCE(amount, 0) 
      FROM payment_orders 
      WHERE task_id = p_task_id AND status = 'refunded'
      LIMIT 1
    )
  WHERE user_id = v_publisher_id;

  -- 发送通知
  INSERT INTO notifications (user_id, type, title, content, data)
  VALUES (
    v_publisher_id,
    'task_cancelled',
    '任务已被管理员取消',
    CONCAT('您的任务已被管理员强制取消，原因：', p_reason),
    jsonb_build_object('task_id', p_task_id, 'reason', p_reason)
  );

  -- 记录操作日志
  INSERT INTO admin_operation_logs (
    admin_id,
    operation_type,
    target_type,
    target_id,
    details
  ) VALUES (
    p_admin_id,
    'force_cancel_task',
    'task',
    p_task_id,
    jsonb_build_object('reason', p_reason)
  );

  RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. 获取任务监控统计
CREATE OR REPLACE FUNCTION get_task_monitor_stats()
RETURNS JSONB AS $$
DECLARE
  v_total_tasks INTEGER;
  v_active_tasks INTEGER;
  v_abnormal_tasks INTEGER;
  v_today_completed INTEGER;
  v_today_cancelled INTEGER;
  v_total_amount NUMERIC;
  v_today_amount NUMERIC;
BEGIN
  -- 总任务数
  SELECT COUNT(*) INTO v_total_tasks FROM tasks;

  -- 进行中的任务
  SELECT COUNT(*) INTO v_active_tasks 
  FROM tasks 
  WHERE status IN ('published', 'in_progress', 'submitted');

  -- 异常任务数
  SELECT COUNT(*) INTO v_abnormal_tasks
  FROM tasks t
  WHERE 
    (t.status IN ('in_progress', 'submitted') AND t.deadline < NOW()) OR
    (t.status = 'published' AND t.created_at < NOW() - INTERVAL '7 days') OR
    (t.status = 'in_progress' AND t.updated_at < NOW() - INTERVAL '3 days');

  -- 今日完成任务数
  SELECT COUNT(*) INTO v_today_completed
  FROM tasks
  WHERE status = 'completed' AND completed_at >= CURRENT_DATE;

  -- 今日取消任务数
  SELECT COUNT(*) INTO v_today_cancelled
  FROM tasks
  WHERE status = 'cancelled' AND cancelled_at >= CURRENT_DATE;

  -- 总交易金额
  SELECT COALESCE(SUM(amount), 0) INTO v_total_amount
  FROM payment_orders
  WHERE status IN ('completed', 'frozen');

  -- 今日交易金额
  SELECT COALESCE(SUM(amount), 0) INTO v_today_amount
  FROM payment_orders
  WHERE status IN ('completed', 'frozen') AND created_at >= CURRENT_DATE;

  RETURN jsonb_build_object(
    'total_tasks', v_total_tasks,
    'active_tasks', v_active_tasks,
    'abnormal_tasks', v_abnormal_tasks,
    'today_completed', v_today_completed,
    'today_cancelled', v_today_cancelled,
    'total_amount', v_total_amount,
    'today_amount', v_today_amount
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 添加注释
COMMENT ON FUNCTION get_tasks_list IS '获取任务列表（支持筛选和搜索）';
COMMENT ON FUNCTION get_task_monitor_detail IS '获取任务监控详情';
COMMENT ON FUNCTION get_abnormal_tasks IS '获取异常任务列表';
COMMENT ON FUNCTION get_payment_orders_list IS '获取支付订单列表';
COMMENT ON FUNCTION force_cancel_task IS '强制取消任务';
COMMENT ON FUNCTION get_task_monitor_stats IS '获取任务监控统计';