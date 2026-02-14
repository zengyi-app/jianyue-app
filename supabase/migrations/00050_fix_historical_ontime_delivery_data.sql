
-- 创建函数：批量修复历史数据中的错误按时判定
CREATE OR REPLACE FUNCTION fix_historical_ontime_delivery()
RETURNS TABLE(
  task_id UUID,
  old_ontime BOOLEAN,
  new_ontime BOOLEAN,
  actual_hours NUMERIC,
  expected_hours INTEGER
) AS $$
BEGIN
  RETURN QUERY
  WITH task_timing AS (
    SELECT 
      t.id as tid,
      t.expected_completion_hours,
      t.work_submitted_at,
      tsh_start.created_at as start_time,
      r.id as rating_id,
      r.is_ontime_delivery as current_ontime,
      -- 计算实际用时（小时）
      EXTRACT(EPOCH FROM (t.work_submitted_at - tsh_start.created_at)) / 3600 as actual_hours,
      -- 判断应该是否按时
      CASE 
        WHEN EXTRACT(EPOCH FROM (t.work_submitted_at - tsh_start.created_at)) / 3600 <= t.expected_completion_hours THEN true
        ELSE false
      END as should_be_ontime
    FROM tasks t
    JOIN task_applications ta ON t.id = ta.task_id AND ta.status = 'accepted'
    LEFT JOIN task_status_history tsh_start ON t.id = tsh_start.task_id AND tsh_start.to_status = 'in_progress'
    LEFT JOIN ratings r ON t.id = r.task_id AND r.ratee_id = ta.creator_id AND r.rater_role = 'publisher'
    WHERE t.status = 'completed'
      AND t.work_submitted_at IS NOT NULL
      AND tsh_start.created_at IS NOT NULL
      AND r.is_ontime_delivery IS NOT NULL
      AND r.is_ontime_delivery != (
        CASE 
          WHEN EXTRACT(EPOCH FROM (t.work_submitted_at - tsh_start.created_at)) / 3600 <= t.expected_completion_hours THEN true
          ELSE false
        END
      )
  ),
  updated_ratings AS (
    UPDATE ratings r
    SET is_ontime_delivery = tt.should_be_ontime
    FROM task_timing tt
    WHERE r.id = tt.rating_id
    RETURNING r.task_id, tt.current_ontime, tt.should_be_ontime, tt.actual_hours, tt.expected_completion_hours
  )
  SELECT 
    ur.task_id,
    ur.current_ontime as old_ontime,
    ur.should_be_ontime as new_ontime,
    ur.actual_hours,
    ur.expected_completion_hours as expected_hours
  FROM updated_ratings ur;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 执行修复并记录结果
DO $$
DECLARE
  fix_count INTEGER;
  fix_record RECORD;
BEGIN
  fix_count := 0;
  
  FOR fix_record IN SELECT * FROM fix_historical_ontime_delivery()
  LOOP
    fix_count := fix_count + 1;
    RAISE NOTICE '修复任务 %: 按时判定从 % 改为 % (实际用时: %小时, 约定: %小时)',
      fix_record.task_id,
      fix_record.old_ontime,
      fix_record.new_ontime,
      ROUND(fix_record.actual_hours::NUMERIC, 2),
      fix_record.expected_hours;
  END LOOP;
  
  RAISE NOTICE '共修复 % 条错误的按时判定记录', fix_count;
END $$;

-- 添加注释
COMMENT ON FUNCTION fix_historical_ontime_delivery() IS '批量修复历史数据中的错误按时判定，使用任务开始时间（选中创作者时间）而非任务创建时间来计算约定完成时间';
