
-- 确保触发器按正确顺序执行
-- 先删除现有触发器
DROP TRIGGER IF EXISTS trigger_create_credit_score ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;

-- 重新创建 handle_new_user 触发器（创建 profile）
CREATE TRIGGER on_auth_user_confirmed
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 重新创建 credit_score 触发器（创建信用分）
-- 使用 AFTER INSERT 并确保在 profile 创建之后
CREATE TRIGGER trigger_create_credit_score
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.create_credit_score_for_new_user();

-- 注释
COMMENT ON TRIGGER on_auth_user_confirmed ON auth.users IS '用户注册时创建 profile 记录';
COMMENT ON TRIGGER trigger_create_credit_score ON auth.users IS '用户注册时创建初始信用分记录';
