
-- 创建函数：重新计算用户的专区徽章经验值
CREATE OR REPLACE FUNCTION recalculate_badge_professional(target_user_id UUID DEFAULT NULL)
RETURNS TABLE(
  uid UUID,
  zt TEXT,
  old_exp NUMERIC,
  new_exp NUMERIC,
  task_count INTEGER
) AS $$
DECLARE
  user_record RECORD;
  zone_record RECORD;
  task_record RECORD;
  total_exp_val NUMERIC;
  task_count_val INTEGER;
  zone_multiplier_val NUMERIC;
  new_level_val INTEGER;
  old_exp_val NUMERIC;
  badge_track_val TEXT;
BEGIN
  -- 如果指定了用户ID，只处理该用户；否则处理所有用户
  FOR user_record IN 
    SELECT DISTINCT t.selected_creator_id as user_id
    FROM tasks t
    WHERE t.status = 'completed'
      AND t.selected_creator_id IS NOT NULL
      AND (target_user_id IS NULL OR t.selected_creator_id = target_user_id)
  LOOP
    -- 对每个专区分别计算
    FOR zone_record IN 
      SELECT DISTINCT t.zone_type
      FROM tasks t
      WHERE t.selected_creator_id = user_record.user_id
        AND t.status = 'completed'
        AND t.zone_type IN ('enterprise', 'ecommerce', 'short_video', 'budget', 'free')
    LOOP
      -- 获取专区调节系数
      SELECT bzm.multiplier INTO zone_multiplier_val
      FROM badge_zone_multiplier bzm
      WHERE bzm.zone_type = zone_record.zone_type;
      
      IF zone_multiplier_val IS NULL THEN
        -- 如果没有找到系数，使用默认值
        CASE zone_record.zone_type
          WHEN 'enterprise' THEN zone_multiplier_val := 1.5;
          WHEN 'ecommerce' THEN zone_multiplier_val := 1.2;
          WHEN 'short_video' THEN zone_multiplier_val := 1.0;
          WHEN 'budget' THEN zone_multiplier_val := 1.0;
          WHEN 'free' THEN zone_multiplier_val := 0.5;
          ELSE zone_multiplier_val := 1.0;
        END CASE;
      END IF;
      
      -- 确定徽章轨道
      IF zone_record.zone_type IN ('enterprise', 'ecommerce', 'short_video') THEN
        badge_track_val := 'professional';
      ELSE
        badge_track_val := 'community';
      END IF;
      
      -- 计算该专区的总经验值
      total_exp_val := 0;
      task_count_val := 0;
      
      FOR task_record IN
        SELECT t.id, t.task_weight, t.budget
        FROM tasks t
        WHERE t.selected_creator_id = user_record.user_id
          AND t.status = 'completed'
          AND t.zone_type = zone_record.zone_type
      LOOP
        -- 使用任务权重 × 专区系数
        total_exp_val := total_exp_val + (COALESCE(task_record.task_weight, 1.0) * zone_multiplier_val);
        task_count_val := task_count_val + 1;
      END LOOP;
      
      -- 计算新等级
      SELECT COALESCE(MAX(bc.level), 1) INTO new_level_val
      FROM badge_config bc
      WHERE bc.badge_track = badge_track_val
        AND total_exp_val >= bc.exp_threshold;
      
      -- 获取旧经验值
      old_exp_val := 0;
      IF badge_track_val = 'professional' THEN
        SELECT bp.total_exp INTO old_exp_val
        FROM badge_professional bp
        WHERE bp.user_id = user_record.user_id AND bp.zone_type = zone_record.zone_type;
      ELSE
        SELECT bc.total_exp INTO old_exp_val
        FROM badge_community bc
        WHERE bc.user_id = user_record.user_id AND bc.zone_type = zone_record.zone_type;
      END IF;
      
      old_exp_val := COALESCE(old_exp_val, 0);
      
      -- 更新或插入徽章记录
      IF badge_track_val = 'professional' THEN
        INSERT INTO badge_professional (user_id, zone_type, total_exp, current_level)
        VALUES (user_record.user_id, zone_record.zone_type, total_exp_val, new_level_val)
        ON CONFLICT (user_id, zone_type)
        DO UPDATE SET 
          total_exp = EXCLUDED.total_exp,
          current_level = EXCLUDED.current_level,
          updated_at = NOW();
      ELSE
        INSERT INTO badge_community (user_id, zone_type, total_exp, current_level)
        VALUES (user_record.user_id, zone_record.zone_type, total_exp_val, new_level_val)
        ON CONFLICT (user_id, zone_type)
        DO UPDATE SET 
          total_exp = EXCLUDED.total_exp,
          current_level = EXCLUDED.current_level,
          updated_at = NOW();
      END IF;
      
      -- 返回结果
      uid := user_record.user_id;
      zt := zone_record.zone_type;
      old_exp := old_exp_val;
      new_exp := total_exp_val;
      task_count := task_count_val;
      RETURN NEXT;
    END LOOP;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 执行数据校正
DO $$
DECLARE
  fix_count INTEGER := 0;
  fix_record RECORD;
BEGIN
  RAISE NOTICE '开始重新计算所有用户的专区徽章经验值...';
  
  FOR fix_record IN SELECT * FROM recalculate_badge_professional()
  LOOP
    fix_count := fix_count + 1;
    RAISE NOTICE '用户 %: 专区 % - 旧经验值: %, 新经验值: %, 任务数: %',
      fix_record.uid,
      fix_record.zt,
      ROUND(fix_record.old_exp, 2),
      ROUND(fix_record.new_exp, 2),
      fix_record.task_count;
  END LOOP;
  
  RAISE NOTICE '共修复 % 条专区徽章记录', fix_count;
END $$;

-- 添加注释
COMMENT ON FUNCTION recalculate_badge_professional IS '重新计算用户的专区徽章经验值，确保只统计作为创作者完成的任务';
