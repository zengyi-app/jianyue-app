-- 为tasks表添加target_length_seconds字段，用于存储精确的时长秒数
-- 保留原有target_length字段用于显示和向后兼容

-- 1. 添加新字段
ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS target_length_seconds INTEGER;

COMMENT ON COLUMN tasks.target_length_seconds IS '目标时长（秒数），用于精确存储和计算，范围：1秒 - 86400秒（24小时）';

-- 2. 创建索引
CREATE INDEX IF NOT EXISTS idx_tasks_target_length_seconds ON tasks(target_length_seconds);

-- 3. 创建函数：将旧的文本格式转换为秒数（取中间值）
CREATE OR REPLACE FUNCTION convert_target_length_to_seconds(length_text TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
BEGIN
  CASE length_text
    WHEN '30秒以内' THEN RETURN 30;
    WHEN '1-2分钟' THEN RETURN 90; -- 1.5分钟
    WHEN '2-5分钟' THEN RETURN 210; -- 3.5分钟
    WHEN '5-10分钟' THEN RETURN 450; -- 7.5分钟
    WHEN '10分钟以上' THEN RETURN 600; -- 10分钟
    ELSE RETURN 60; -- 默认1分钟
  END CASE;
END;
$$;

COMMENT ON FUNCTION convert_target_length_to_seconds IS '将旧的目标时长文本格式转换为秒数（取范围中间值）';

-- 4. 迁移现有数据：将旧的文本格式转换为秒数
UPDATE tasks
SET target_length_seconds = convert_target_length_to_seconds(target_length)
WHERE target_length IS NOT NULL AND target_length_seconds IS NULL;

-- 5. 创建函数：将秒数转换为易读格式
CREATE OR REPLACE FUNCTION format_duration_seconds(seconds INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  minutes INTEGER;
  hours INTEGER;
BEGIN
  IF seconds IS NULL THEN
    RETURN NULL;
  END IF;
  
  -- 小于60秒，显示秒
  IF seconds < 60 THEN
    RETURN seconds || '秒';
  END IF;
  
  -- 小于3600秒（1小时），显示分钟
  IF seconds < 3600 THEN
    minutes := seconds / 60;
    -- 如果是整分钟，只显示分钟
    IF seconds % 60 = 0 THEN
      RETURN minutes || '分钟';
    ELSE
      -- 否则显示分钟和秒
      RETURN minutes || '分' || (seconds % 60) || '秒';
    END IF;
  END IF;
  
  -- 大于等于3600秒，显示小时和分钟
  hours := seconds / 3600;
  minutes := (seconds % 3600) / 60;
  
  IF minutes = 0 THEN
    RETURN hours || '小时';
  ELSE
    RETURN hours || '小时' || minutes || '分钟';
  END IF;
END;
$$;

COMMENT ON FUNCTION format_duration_seconds IS '将秒数转换为易读的时长格式（如：45秒、2分钟、1小时30分钟）';

-- 6. 验证数据迁移
DO $$
DECLARE
  total_tasks INTEGER;
  migrated_tasks INTEGER;
BEGIN
  SELECT COUNT(*) INTO total_tasks FROM tasks WHERE target_length IS NOT NULL;
  SELECT COUNT(*) INTO migrated_tasks FROM tasks WHERE target_length_seconds IS NOT NULL;
  
  RAISE NOTICE '=== 目标时长数据迁移完成 ===';
  RAISE NOTICE '总任务数（有时长）: %', total_tasks;
  RAISE NOTICE '已迁移任务数: %', migrated_tasks;
  RAISE NOTICE '迁移规则：';
  RAISE NOTICE '  - 30秒以内 → 30秒';
  RAISE NOTICE '  - 1-2分钟 → 90秒';
  RAISE NOTICE '  - 2-5分钟 → 210秒';
  RAISE NOTICE '  - 5-10分钟 → 450秒';
  RAISE NOTICE '  - 10分钟以上 → 600秒';
END;
$$;
