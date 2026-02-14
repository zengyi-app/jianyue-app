
-- 为 tasks 表的 status 枚举添加 arbitration_completed 状态
-- 表示任务经过仲裁裁决完成

-- 添加新的枚举值
ALTER TYPE task_status ADD VALUE IF NOT EXISTS 'arbitration_completed';

-- 添加注释说明
COMMENT ON TYPE task_status IS '任务状态枚举：pending（待接取）、in_progress（进行中）、completed（已完成）、cancelled（已取消）、arbitration_completed（仲裁完成）';

-- 为 tasks 表添加裁决相关字段（如果不存在）
DO $$ 
BEGIN
  -- 添加裁决结论字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'arbitration_decision'
  ) THEN
    ALTER TABLE tasks ADD COLUMN arbitration_decision TEXT;
    COMMENT ON COLUMN tasks.arbitration_decision IS '仲裁裁决结论';
  END IF;

  -- 添加裁决时间字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'arbitration_completed_at'
  ) THEN
    ALTER TABLE tasks ADD COLUMN arbitration_completed_at TIMESTAMPTZ;
    COMMENT ON COLUMN tasks.arbitration_completed_at IS '仲裁完成时间';
  END IF;

  -- 添加裁决资金去向字段
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'arbitration_fund_distribution'
  ) THEN
    ALTER TABLE tasks ADD COLUMN arbitration_fund_distribution JSONB;
    COMMENT ON COLUMN tasks.arbitration_fund_distribution IS '仲裁资金分配详情：{publisher_amount, creator_amount, platform_fee}';
  END IF;
END $$;
