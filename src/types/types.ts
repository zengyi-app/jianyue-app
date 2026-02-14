// 类型定义
export type UserRole = 'user' | 'admin';
export type TaskStatus = 'published' | 'in_progress' | 'submitted' | 'completed' | 'cancelled' | 'disputed' | 'arbitration_completed';
export type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';
export type CancellationRequestStatus = 'pending' | 'approved' | 'rejected' | 'completed';
export type ArbitrationStatus = 'pending' | 'in_review' | 'resolved' | 'rejected';
export type ZoneType = 'douyin' | 'ecommerce' | 'enterprise' | 'budget_100' | 'free';

export interface Profile {
  id: string;
  phone: string;
  nickname?: string;
  avatar_url?: string;
  bio?: string;
  role: UserRole;
  // 旧的5分制评分系统（已废弃，保留兼容）
  creator_completion_rate: number;
  creator_rating: number;
  creator_ontime_rate: number;
  creator_total_tasks: number;
  publisher_completion_rate: number;
  publisher_rating: number;
  publisher_total_tasks: number;
  current_tasks_count: number;
  // 动态信用额度系统
  credit_quota_points?: number; // 用户总额度点（基于信用分）
  quota_points_used?: number; // 已使用的额度点
  created_at: string;
  updated_at: string;
}

// 新的100分信用系统
export interface CreditScore {
  user_id: string;
  overall_score?: number; // 已废弃：综合信用分（保留字段以兼容旧数据）
  creator_score: number; // 创作者系统信用分（0-100）
  publisher_score: number; // 发布者系统信用分（0-100）
  creator_adjustment?: number; // 创作者调整信用分（可正可负）
  publisher_adjustment?: number; // 发布者调整信用分（可正可负）
  creator_completion_rate: number; // 创作者完成率
  creator_ontime_rate: number; // 创作者按时率
  creator_rating_rate: number; // 创作者好评率
  weighted_creator_completion_rate: number; // 加权创作者完成率
  weighted_creator_ontime_rate: number; // 加权创作者按时率
  weighted_creator_rating_rate: number; // 加权创作者好评率
  publisher_completion_rate: number; // 发布者完成率
  publisher_rating_rate: number; // 发布者好评率
  weighted_publisher_completion_rate: number; // 加权发布者完成率
  weighted_publisher_rating_rate: number; // 加权发布者好评率
  total_tasks_taken: number; // 总接单量
  total_tasks_completed: number; // 总完成量
  total_tasks_published: number; // 总发布量
  total_task_weight_taken: number; // 总接单权重
  total_task_weight_completed: number; // 总完成权重
  total_task_weight_published: number; // 总发布权重
  total_good_ratings: number; // 总好评数
  total_bad_ratings: number; // 总差评数
  creator_good_reviews: number; // 创作者好评数
  creator_bad_reviews: number; // 创作者差评数
  publisher_good_reviews: number; // 发布者好评数
  publisher_bad_reviews: number; // 发布者差评数
  consecutive_good_ratings: number; // 连续好评数
  consecutive_ontime_deliveries: number; // 连续按时交付数
  updated_at: string;
}

// 扩展Profile，包含新的信用分数据
export interface ProfileWithCredit extends Profile {
  credit_score?: CreditScore;
}

export interface Portfolio {
  id: string;
  user_id: string;
  title: string;
  video_url?: string;
  external_link?: string;
  thumbnail_url?: string;
  description?: string;
  is_approved?: boolean; // 开发阶段：可选字段，数据库默认为true
  created_at: string;
}

export interface Task {
  id: string;
  task_number?: string; // 任务编号，格式：JY+年月日+5位序号，例如：JY2026020300001
  publisher_id: string;
  title: string;
  description: string;
  budget: number;
  deadline: string;
  expected_completion_hours?: number; // 约定完成时间（小时数）
  target_length?: string; // 目标时长（通用必填字段，文本描述）
  target_length_seconds?: number; // 目标时长（秒数，用于精确计算）
  reference_videos?: string[];
  reference_links?: string[];
  tags?: string[];
  zone_type: ZoneType; // 任务所属专区
  task_weight?: number; // 任务权重（基于专区系数和预算系数计算）
  extra_fields?: Record<string, string>; // 专区特有字段数据
  status: TaskStatus;
  payment_status?: PaymentStatus; // 支付状态
  quota_points_cost?: number; // 任务消耗的额度点（基于金额计算）
  selected_creator_id?: string;
  applications_count: number;
  max_applications: number;
  publisher_confirmed: boolean;
  creator_confirmed: boolean;
  work_submitted_at?: string; // 创作者提交作品的时间
  arbitration_decision?: string; // 仲裁裁决结论
  arbitration_completed_at?: string; // 仲裁完成时间
  arbitration_fund_distribution?: {
    publisher_amount: number;
    creator_amount: number;
    platform_fee: number;
    decision: string;
    decision_reason: string;
  }; // 仲裁资金分配详情
  created_at: string;
  updated_at: string;
  publisher?: Profile;
  selected_creator?: Profile;
}

export interface TaskApplication {
  id: string;
  task_id: string;
  creator_id: string;
  portfolio_ids?: string[];
  portfolio_links?: string[];
  introduction: string;
  status: ApplicationStatus;
  created_at: string;
  creator?: Profile;
  portfolios?: Portfolio[];
  task?: Task;
}

export type MessageType = 'text' | 'image' | 'video';

export interface TaskChat {
  id: string;
  task_id: string;
  sender_id: string;
  receiver_id: string;
  message?: string;
  message_type: MessageType;
  media_url?: string;
  sender_type: 'user' | 'admin'; // 消息发送者类型：user=普通用户, admin=平台管理员
  created_at: string;
  sender?: Profile;
}

export type NotificationType = 
  | 'task_apply'              // 任务申请
  | 'apply_full'              // 申请满额
  | 'match_success'           // 匹配成功
  | 'selected'                // 被选中
  | 'application_rejected'    // 申请被拒
  | 'rejected'                // 申请被拒（旧格式，兼容）
  | 'work_submitted'          // 作品提交
  | 'review_passed'           // 验收通过
  | 'need_revision'           // 需修改
  | 'task_completed'          // 任务完成
  | 'task_confirmed'          // 任务确认
  | 'task_cancelled'          // 任务取消
  | 'task_update'             // 任务更新（包括取消申请）
  | 'quota_released'          // 额度释放
  | 'review_reminder'         // 评价提醒
  | 'review_received'         // 收到评价
  | 'credit_updated'          // 信用分更新
  | 'badge_upgrade'           // 徽章升级
  | 'deadline_reminder'       // 截止时间提醒
  | 'financial';              // 财务变动

export type NotificationRelatedType = 'task' | 'user' | 'system';

export interface NotificationMetadata {
  task_id?: string;
  task_title?: string;
  creator_name?: string;
  publisher_name?: string;
  applicant_count?: number;
  action_url?: string;
  [key: string]: any;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  content: string;
  related_type: NotificationRelatedType;
  related_id?: string;
  metadata?: NotificationMetadata;
  is_read: boolean;
  created_at: string;
}

export interface TaskSubmission {
  id: string;
  task_id: string;
  creator_id: string;
  submission_url: string;
  description?: string;
  status: SubmissionStatus;
  feedback?: string;
  version: number;
  created_at: string;
  reviewed_at?: string;
}

export interface TaskStatusHistory {
  id: string;
  task_id: string;
  from_status?: string;
  to_status: string;
  changed_by?: string;
  change_type: 'status_change' | 'creator_selected' | 'application_rejected' | 'task_cancelled';
  metadata?: Record<string, any>;
  created_at: string;
}

export interface SelectCreatorResult {
  success: boolean;
  selected_creator_id: string;
  rejected_count: number;
  rejected_creator_ids: string[];
}

// 信用系统类型定义
export type RaterRole = 'creator' | 'publisher';

export interface Rating {
  id: string;
  task_id: string;
  rater_id: string;
  ratee_id: string;
  rater_role: RaterRole;
  rating: number; // 1-5星
  comment?: string;
  created_at: string;
  rater?: Profile;
  ratee?: Profile;
  task?: Task;
}

export interface CreditScore {
  user_id: string;
  overall_score?: number; // 已废弃：综合评分（保留字段以兼容旧数据）
  creator_score: number; // 创作者信用分 0-100（独立计算）
  publisher_score: number; // 发布者信用分 0-100（独立计算）
  creator_completion_rate: number; // 创作者完成率（简单计数）
  creator_ontime_rate: number; // 创作者按时率（简单计数）
  creator_rating_rate: number; // 创作者好评率（简单计数）
  weighted_creator_completion_rate: number; // 加权创作者完成率
  weighted_creator_ontime_rate: number; // 加权创作者按时率
  weighted_creator_rating_rate: number; // 加权创作者好评率
  publisher_completion_rate: number; // 发布者完成率（简单计数）
  publisher_rating_rate: number; // 发布者好评率（简单计数）
  weighted_publisher_completion_rate: number; // 加权发布者完成率
  weighted_publisher_rating_rate: number; // 加权发布者好评率
  total_tasks_taken: number; // 接取任务总数
  total_tasks_completed: number; // 完成任务总数
  total_tasks_published: number; // 发布任务总数
  total_task_weight_taken: number; // 接取任务的总权重
  total_task_weight_completed: number; // 完成任务的总权重
  total_task_weight_published: number; // 发布任务的总权重
  total_good_ratings: number; // 好评总数（已废弃，保留兼容）
  total_bad_ratings: number; // 差评总数（已废弃，保留兼容）
  creator_good_reviews: number; // 创作者获得的好评数（4-5星，来自发布者）
  creator_bad_reviews: number; // 创作者获得的差评数（1-2星，来自发布者）
  publisher_good_reviews: number; // 发布者获得的好评数（4-5星，来自创作者）
  publisher_bad_reviews: number; // 发布者获得的差评数（1-2星，来自创作者）
  consecutive_good_ratings: number; // 连续好评数
  consecutive_ontime_deliveries: number; // 连续按时交付数
  updated_at: string;
}

export interface CreditHistory {
  id: string;
  user_id: string;
  score_change: number; // 分数变化
  reason: string; // 变化原因
  task_id?: string;
  created_at: string;
  task?: Task;
}

export type CreditLevel = 'outstanding' | 'excellent' | 'good' | 'average' | 'poor' | 'bad';

export interface CreditLevelInfo {
  level: CreditLevel;
  label: string;
  description?: string; // 等级描述
  color: string;
  minScore: number;
  maxScore: number;
}

// 任务取消申请
export interface TaskCancellationRequest {
  id: string;
  task_id: string;
  requester_id: string;
  responder_id: string;
  reason: string;
  status: CancellationRequestStatus;
  responder_note?: string;
  responded_at?: string;
  created_at: string;
  updated_at: string;
  requester?: Profile;
  responder?: Profile;
  task?: Task;
}

// 任务仲裁（保留接口）
export interface TaskArbitration {
  id: string;
  task_id: string;
  cancellation_request_id?: string;
  applicant_id: string;
  reason: string;
  evidence?: string;
  status: ArbitrationStatus;
  admin_note?: string;
  resolution?: string;
  resolved_by?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
  applicant?: Profile;
  task?: Task;
}

// 评价记录
export interface Review {
  id: string;
  task_id: string;
  rater_id: string; // 评价者ID
  ratee_id: string; // 被评价者ID
  rater_role: 'creator' | 'publisher'; // 评价者角色
  rating: number; // 星级（1-5）
  comment?: string; // 评价内容
  created_at: string;
  // 关联数据
  rater?: Profile; // 评价者信息
  ratee?: Profile; // 被评价者信息
  task?: Task; // 任务信息
}

// 评价记录（带任务详情）
export interface ReviewWithTask extends Review {
  task: Task; // 必须包含任务信息
}

// 任务问答区
export interface TaskQA {
  id: string;
  task_id: string;
  user_id: string;
  parent_id?: string; // 父留言ID，null表示顶级留言
  content: string;
  is_folded: boolean; // 是否被折叠
  created_at: string;
  // 关联数据
  user?: Profile; // 留言者信息
  replies?: TaskQAWithUser[]; // 回复列表
}

// 带用户信息的问答记录
export interface TaskQAWithUser extends TaskQA {
  user: Profile; // 必须包含用户信息
  credit_score?: number; // 用户当前信用分
}

// 问答举报记录
export interface TaskQAReport {
  id: string;
  qa_id: string;
  reporter_id: string;
  reason: string;
  status: 'pending' | 'reviewed' | 'rejected';
  created_at: string;
}

// 禁言用户
export interface QABannedUser {
  user_id: string;
  banned_until?: string; // null表示永久禁言
  reason: string;
  created_at: string;
}

// =====================================================
// 虚拟支付系统类型定义
// =====================================================

// 支付状态
export type PaymentStatus = 'unpaid' | 'paid' | 'in_escrow' | 'settled' | 'refunded';

// 订单类型
export type OrderType = 'deposit' | 'payment' | 'refund' | 'recharge' | 'withdrawal';

// 订单状态
export type OrderStatus = 'pending' | 'approved' | 'processing' | 'completed' | 'cancelled' | 'refunded' | 'failed';

// 担保状态
export type EscrowStatus = 'frozen' | 'released' | 'refunded';

// 虚拟账户
export interface VirtualAccount {
  user_id: string;
  balance: number; // 可用余额
  frozen_amount: number; // 冻结金额
  total_income: number; // 累计收入
  total_expense: number; // 累计支出
  created_at: string;
  updated_at: string;
}

// 支付订单
export interface PaymentOrder {
  id: string;
  order_no: string; // 订单号
  task_id?: string; // 关联任务
  payer_id: string; // 付款方
  payee_id?: string; // 收款方
  amount: number; // 订单金额
  commission: number; // 平台佣金
  actual_amount: number; // 实际到账金额
  order_type: OrderType; // 订单类型
  status: OrderStatus; // 订单状态
  notes?: string; // 备注
  created_at: string;
  completed_at?: string;
  // 提现相关字段
  withdrawal_method?: 'bank_card' | 'alipay' | 'wechat'; // 提现方式
  withdrawal_account?: any; // 提现账户信息（JSONB）
  rejection_reason?: string; // 拒绝原因
  reviewed_by?: string; // 审核人ID
  reviewed_at?: string; // 审核时间
}

// 担保记录
export interface EscrowRecord {
  id: string;
  task_id: string; // 关联任务
  payment_order_id: string; // 关联支付订单
  amount: number; // 担保金额
  status: EscrowStatus; // 担保状态
  frozen_at: string; // 冻结时间
  released_at?: string; // 解冻时间
  notes?: string; // 备注
  created_at: string;
}

// 结算日志
export interface SettlementLog {
  id: string;
  task_id: string; // 关联任务
  payment_order_id: string; // 关联支付订单
  recipient_id: string; // 收款方
  original_amount: number; // 原始金额
  commission_rate: number; // 佣金比例
  commission_amount: number; // 佣金金额
  final_amount: number; // 最终金额
  settled_at: string; // 结算时间
  notes?: string; // 备注
  created_at: string;
}

// 支付订单（带用户信息）
export interface PaymentOrderWithUsers extends PaymentOrder {
  payer?: Profile;
  payee?: Profile;
  task?: Task;
}

// ==================== 动态信用额度系统 ====================

// 额度规则类型
export type QuotaRuleType = 'credit_quota' | 'task_cost';

// 额度规则
export interface QuotaRule {
  id: string;
  rule_type: QuotaRuleType;
  min_value: number; // 最小值（信用分或金额）
  max_value: number | null; // 最大值（NULL 表示无上限）
  points: number; // 分配的点数或消耗的点数
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// 用户额度点详情
export interface UserQuotaDetails {
  credit_score: number; // 用户信用分
  total_points: number; // 总额度点
  used_points: number; // 已使用点数
  available_points: number; // 可用点数
}
