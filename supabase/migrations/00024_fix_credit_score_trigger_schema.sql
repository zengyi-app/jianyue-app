
-- 修复触发器函数，明确指定 schema
CREATE OR REPLACE FUNCTION public.create_credit_score_for_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- 明确使用 public schema
  INSERT INTO public.credit_scores (user_id, overall_score)
  VALUES (NEW.id, 80)
  ON CONFLICT (user_id) DO NOTHING;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- 记录错误但不阻止用户创建
    RAISE WARNING 'Failed to create credit score for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- 确保触发器存在并正确配置
DROP TRIGGER IF EXISTS trigger_create_credit_score ON auth.users;

CREATE TRIGGER trigger_create_credit_score
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.create_credit_score_for_new_user();

-- 添加注释
COMMENT ON FUNCTION public.create_credit_score_for_new_user() IS '用户注册时自动创建初始信用分记录（80分）';
