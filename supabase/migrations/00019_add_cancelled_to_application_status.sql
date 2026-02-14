-- 添加 'cancelled' 到 application_status 枚举类型
ALTER TYPE application_status ADD VALUE IF NOT EXISTS 'cancelled';

COMMENT ON TYPE application_status IS '申请状态：pending-待处理，accepted-已接受，rejected-已拒绝，cancelled-已取消';