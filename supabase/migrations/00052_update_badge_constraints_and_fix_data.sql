
-- 1. 更新badge_community表的约束，支持budget_100
ALTER TABLE badge_community DROP CONSTRAINT IF EXISTS badge_community_zone_type_check;
ALTER TABLE badge_community ADD CONSTRAINT badge_community_zone_type_check 
  CHECK (zone_type IN ('budget', 'budget_100', 'free'));

-- 2. 更新badge_professional表的约束，支持douyin
ALTER TABLE badge_professional DROP CONSTRAINT IF EXISTS badge_professional_zone_type_check;
ALTER TABLE badge_professional ADD CONSTRAINT badge_professional_zone_type_check 
  CHECK (zone_type IN ('enterprise', 'ecommerce', 'short_video', 'douyin'));

-- 3. 添加缺失的专区类型配置
INSERT INTO badge_zone_multiplier (zone_type, multiplier, badge_track, description)
VALUES 
  ('budget_100', 1.0, 'community', '百元专区：活跃贡献徽章，系数1.0'),
  ('douyin', 1.0, 'professional', '抖音专区：专业能力徽章，系数1.0')
ON CONFLICT (zone_type) DO UPDATE SET
  multiplier = EXCLUDED.multiplier,
  badge_track = EXCLUDED.badge_track,
  description = EXCLUDED.description;

-- 4. 重新执行数据校正
DO $$
DECLARE
  fix_count INTEGER := 0;
  fix_record RECORD;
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
  RAISE NOTICE '开始重新计算所有用户的专区徽章经验值...';
  
  -- 遍历所有完成任务的创作者
  FOR user_record IN 
    SELECT DISTINCT t.selected_creator_id as user_id
    FROM tasks t
    WHERE t.status = 'completed'
      AND t.selected_creator_id IS NOT NULL
  LOOP
    -- 对每个专区分别计算
    FOR zone_record IN 
      SELECT DISTINCT t.zone_type
      FROM tasks t
      WHERE t.selected_creator_id = user_record.user_id
        AND t.status = 'completed'
        AND t.zone_type IS NOT NULL
    LOOP
      -- 获取专区调节系数和徽章轨道
      SELECT bzm.multiplier, bzm.badge_track 
      INTO zone_multiplier_val, badge_track_val
      FROM badge_zone_multiplier bzm
      WHERE bzm.zone_type = zone_record.zone_type;
      
      IF zone_multiplier_val IS NULL THEN
        RAISE NOTICE '跳过未配置的专区: %', zone_record.zone_type;
        CONTINUE;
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
      
      fix_count := fix_count + 1;
      RAISE NOTICE '用户 %: 专区 % - 旧经验值: %, 新经验值: %, 任务数: %',
        user_record.user_id,
        zone_record.zone_type,
        ROUND(old_exp_val, 2),
        ROUND(total_exp_val, 2),
        task_count_val;
    END LOOP;
  END LOOP;
  
  RAISE NOTICE '共修复 % 条专区徽章记录', fix_count;
END $$;
