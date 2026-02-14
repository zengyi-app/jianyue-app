
-- 创建函数：检测并清理徽章重复数据
CREATE OR REPLACE FUNCTION clean_duplicate_badges()
RETURNS TABLE(
  table_name TEXT,
  user_id UUID,
  zone_type TEXT,
  duplicates_removed INTEGER,
  kept_record_id UUID,
  kept_exp NUMERIC
) AS $$
DECLARE
  dup_record RECORD;
  records_to_delete UUID[];
  record_to_keep UUID;
  keep_exp NUMERIC;
BEGIN
  -- 清理badge_professional表的重复数据
  FOR dup_record IN 
    SELECT 
      bp.user_id as uid,
      bp.zone_type as zt,
      COUNT(*) as dup_count,
      array_agg(bp.id ORDER BY bp.total_exp DESC, bp.updated_at DESC) as all_ids,
      array_agg(bp.total_exp ORDER BY bp.total_exp DESC, bp.updated_at DESC) as all_exps
    FROM badge_professional bp
    GROUP BY bp.user_id, bp.zone_type
    HAVING COUNT(*) > 1
  LOOP
    -- 保留经验值最高的记录
    record_to_keep := dup_record.all_ids[1];
    keep_exp := dup_record.all_exps[1];
    records_to_delete := dup_record.all_ids[2:];
    
    -- 删除其他重复记录
    DELETE FROM badge_professional
    WHERE id = ANY(records_to_delete);
    
    -- 返回清理结果
    table_name := 'badge_professional';
    user_id := dup_record.uid;
    zone_type := dup_record.zt;
    duplicates_removed := array_length(records_to_delete, 1);
    kept_record_id := record_to_keep;
    kept_exp := keep_exp;
    RETURN NEXT;
  END LOOP;
  
  -- 清理badge_community表的重复数据
  FOR dup_record IN 
    SELECT 
      bc.user_id as uid,
      bc.zone_type as zt,
      COUNT(*) as dup_count,
      array_agg(bc.id ORDER BY bc.total_exp DESC, bc.updated_at DESC) as all_ids,
      array_agg(bc.total_exp ORDER BY bc.total_exp DESC, bc.updated_at DESC) as all_exps
    FROM badge_community bc
    GROUP BY bc.user_id, bc.zone_type
    HAVING COUNT(*) > 1
  LOOP
    -- 保留经验值最高的记录
    record_to_keep := dup_record.all_ids[1];
    keep_exp := dup_record.all_exps[1];
    records_to_delete := dup_record.all_ids[2:];
    
    -- 删除其他重复记录
    DELETE FROM badge_community
    WHERE id = ANY(records_to_delete);
    
    -- 返回清理结果
    table_name := 'badge_community';
    user_id := dup_record.uid;
    zone_type := dup_record.zt;
    duplicates_removed := array_length(records_to_delete, 1);
    kept_record_id := record_to_keep;
    kept_exp := keep_exp;
    RETURN NEXT;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION clean_duplicate_badges IS '检测并清理徽章重复数据，保留经验值最高的记录';

-- 执行一次清理（当前应该没有重复数据）
DO $$
DECLARE
  clean_count INTEGER := 0;
  clean_record RECORD;
BEGIN
  RAISE NOTICE '开始检查并清理徽章重复数据...';
  
  FOR clean_record IN SELECT * FROM clean_duplicate_badges()
  LOOP
    clean_count := clean_count + 1;
    RAISE NOTICE '表 %: 用户 % 的 % 专区，删除了 % 条重复记录，保留记录ID: %, 经验值: %',
      clean_record.table_name,
      clean_record.user_id,
      clean_record.zone_type,
      clean_record.duplicates_removed,
      clean_record.kept_record_id,
      clean_record.kept_exp;
  END LOOP;
  
  IF clean_count = 0 THEN
    RAISE NOTICE '✓ 未发现重复数据，数据库状态良好';
  ELSE
    RAISE NOTICE '共清理 % 组重复数据', clean_count;
  END IF;
END $$;
