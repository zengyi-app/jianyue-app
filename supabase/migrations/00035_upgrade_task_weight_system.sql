-- 信用系统升级：基于任务权重的科学计算模型
-- 核心变更：从"按任务个数计数"改为"按任务价值加权"

-- 1. 删除旧的权重计算函数和触发器
DROP TRIGGER IF EXISTS trigger_update_task_weight ON tasks;
DROP FUNCTION IF EXISTS calculate_task_weight(text, numeric);

-- 2. 创建新的权重计算函数
-- 新公式：W = 金额基础权重(M) × 专区调节系数(Z)
-- M = 1 + log₁₀(任务金额 / 150)
-- Z: 企业1.15、电商1.05、短视频1.00、百元0.75、免费0.30
CREATE OR REPLACE FUNCTION calculate_task_weight(
  zone_type_param text,
  budget_param numeric
) RETURNS numeric AS $$
DECLARE
  zone_coefficient numeric;
  amount_base_weight numeric;
  final_weight numeric;
  base_amount numeric := 150; -- 基准金额150元
BEGIN
  -- 确定专区调节系数 (Z)
  CASE zone_type_param
    WHEN 'enterprise' THEN zone_coefficient := 1.15;  -- 企业专区
    WHEN 'ecommerce' THEN zone_coefficient := 1.05;   -- 电商专区
    WHEN 'douyin', 'vlog', 'short_video' THEN zone_coefficient := 1.00; -- 短视频专区（标准基准）
    WHEN 'hundred' THEN zone_coefficient := 0.75;     -- 百元专区
    WHEN 'free', 'practice' THEN zone_coefficient := 0.30; -- 免费专区（极低权重）
    ELSE zone_coefficient := 1.00; -- 默认标准权重
  END CASE;

  -- 计算金额基础权重 (M)
  -- M = 1 + log₁₀(任务金额 / 150)
  IF budget_param <= 0 THEN
    amount_base_weight := 0.30; -- 免费任务最低权重
  ELSE
    amount_base_weight := 1 + log(10, budget_param / base_amount);
    -- 确保权重不小于0.30
    IF amount_base_weight < 0.30 THEN
      amount_base_weight := 0.30;
    END IF;
  END IF;

  -- 计算最终权重：W = M × Z
  final_weight := amount_base_weight * zone_coefficient;

  -- 四舍五入到小数点后2位
  RETURN ROUND(final_weight::numeric, 2);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 3. 创建触发器函数：自动计算任务权重
CREATE OR REPLACE FUNCTION update_task_weight()
RETURNS TRIGGER AS $$
BEGIN
  NEW.task_weight := calculate_task_weight(NEW.zone_type, NEW.budget);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. 创建触发器：在任务创建或更新时自动计算权重
CREATE TRIGGER trigger_update_task_weight
  BEFORE INSERT OR UPDATE OF zone_type, budget ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_task_weight();

-- 5. 批量更新所有现有任务的权重
UPDATE tasks
SET task_weight = calculate_task_weight(zone_type, budget);

-- 6. 验证权重计算结果
-- 查看不同专区和金额的任务权重分布
SELECT 
  zone_type,
  budget,
  task_weight,
  calculate_task_weight(zone_type, budget) as recalculated_weight
FROM tasks
ORDER BY task_weight DESC
LIMIT 20;

-- 7. 添加注释说明
COMMENT ON FUNCTION calculate_task_weight(text, numeric) IS '
计算任务权重的科学模型
公式：W = 金额基础权重(M) × 专区调节系数(Z)
其中：
- M = 1 + log₁₀(任务金额 / 150)，基准金额为150元
- Z: 企业1.15、电商1.05、短视频1.00、百元0.75、免费0.30
目的：让高金额、高专业门槛的任务对信用成长贡献更大
';

COMMENT ON COLUMN tasks.task_weight IS '
任务权重（基于科学计算模型）
计算公式：W = [1 + log₁₀(金额/150)] × 专区系数
用于信用分的加权计算，高价值任务权重更大
';
