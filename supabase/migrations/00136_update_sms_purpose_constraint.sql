-- 删除旧的约束
ALTER TABLE sms_verification_codes 
DROP CONSTRAINT IF EXISTS sms_verification_codes_purpose_check;

-- 添加新的约束，包含 task_payment
ALTER TABLE sms_verification_codes 
ADD CONSTRAINT sms_verification_codes_purpose_check 
CHECK (purpose = ANY (ARRAY['admin_login'::text, 'user_register'::text, 'user_login'::text, 'reset_password'::text, 'task_payment'::text]));