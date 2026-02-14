-- 修复仪表盘统计函数（credit_score改为credit_points）

CREATE OR REPLACE FUNCTION get_admin_dashboard_stats()
RETURNS JSONB AS $$
DECLARE
  v_stats JSONB;
  v_today_start TIMESTAMPTZ;
BEGIN
  v_today_start := DATE_TRUNC('day', NOW());

  SELECT jsonb_build_object(
    -- 今日数据
    'today', jsonb_build_object(
      'new_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE created_at >= v_today_start
      ),
      'completed_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status = 'completed' 
          AND updated_at >= v_today_start
      ),
      'new_users', (
        SELECT COUNT(*) FROM profiles 
        WHERE created_at >= v_today_start
      ),
      'new_publishers', (
        SELECT COUNT(DISTINCT publisher_id) FROM tasks 
        WHERE created_at >= v_today_start
      ),
      'new_creators', (
        SELECT COUNT(DISTINCT creator_id) FROM task_applications 
        WHERE created_at >= v_today_start
      ),
      'pending_disputes', (
        SELECT COUNT(*) FROM disputes 
        WHERE status IN ('pending', 'in_communication', 'awaiting_decision')
      ),
      'pending_reviews', (
        SELECT COUNT(*) FROM content_reviews 
        WHERE status = 'pending'
      )
    ),
    
    -- 用户统计
    'users', jsonb_build_object(
      'total_users', (SELECT COUNT(*) FROM profiles),
      'high_credit_creators', (
        SELECT COUNT(*) FROM profiles 
        WHERE credit_points >= 80
      )
    ),
    
    -- 任务统计
    'tasks', jsonb_build_object(
      'total_tasks', (SELECT COUNT(*) FROM tasks),
      'active_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status IN ('open', 'in_progress')
      ),
      'completed_tasks', (
        SELECT COUNT(*) FROM tasks 
        WHERE status = 'completed'
      )
    ),
    
    -- 财务统计
    'finance', jsonb_build_object(
      'total_transaction_amount', (
        SELECT COALESCE(SUM(amount), 0) FROM payment_orders 
        WHERE status = 'completed'
      ),
      'platform_commission', (
        SELECT COALESCE(SUM(commission_amount), 0) FROM settlement_logs
      )
    )
  ) INTO v_stats;

  RETURN v_stats;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_admin_dashboard_stats IS '获取管理员仪表盘统计数据（已修复credit_points字段名）';