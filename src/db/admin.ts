/**
 * 管理员后台API
 */
import { supabase } from '@/db/supabase';

// ==================== 辅助函数 ====================

/**
 * 获取当前登录的管理员ID（user_id）
 */
function getCurrentAdminId(): string {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) {
    throw new Error('未登录');
  }
  try {
    const admin = JSON.parse(adminUser);
    // 新的管理员认证系统使用 user_id
    if (!admin.user_id) {
      throw new Error('管理员信息无效');
    }
    return admin.user_id;
  } catch (error) {
    console.error('管理员信息解析失败:', error);
    throw new Error('管理员信息解析失败');
  }
}

// ==================== 类型定义 ====================

export interface AdminUser {
  id: string;
  mobile: string;
  role: 'super_admin' | 'content_reviewer' | 'dispute_arbitrator' | 'operation_manager';
  is_active: boolean;
  last_login_at?: string;
  last_login_ip?: string;
  created_at: string;
}

export interface Dispute {
  id: string;
  task_id: string;
  task_title?: string;
  publisher_id: string;
  publisher_name?: string;
  creator_id: string;
  creator_name?: string;
  dispute_type: 'quality_issue' | 'delivery_delay' | 'requirement_mismatch' | 'communication_issue' | 'other';
  amount: number;
  status: 'pending' | 'in_communication' | 'awaiting_decision' | 'resolved' | 'closed' | 'cancelled';
  priority: 'urgent' | 'high' | 'normal' | 'low';
  publisher_claim: string;
  creator_response?: string;
  evidence_urls?: string[];
  decision?: 'support_publisher' | 'support_creator' | 'compromise';
  decision_reason?: string;
  refund_amount?: number;
  payout_amount?: number;
  created_at: string;
  resolved_at?: string;
  assigned_to?: string;
  assigned_to_name?: string;
}

export interface DisputeDetail {
  // 纠纷基本信息
  id: string;
  task_id: string;
  dispute_type: 'quality_issue' | 'delivery_delay' | 'requirement_mismatch' | 'communication_issue' | 'other';
  amount: number;
  status: 'pending' | 'in_communication' | 'awaiting_decision' | 'resolved' | 'closed' | 'cancelled';
  priority: 'urgent' | 'high' | 'normal' | 'low';
  publisher_claim: string;
  creator_response?: string;
  evidence_urls?: string[];
  initiated_by: 'publisher' | 'creator';
  description: string;
  created_at: string;
  resolved_at?: string;
  
  // 任务信息
  task_number?: string;
  task_title: string;
  task_description: string;
  task_status: string;
  task_budget: number;
  task_deadline: string;
  
  // 发布者信息
  publisher_id: string;
  publisher_phone: string;
  publisher_name?: string;
  publisher_avatar?: string;
  publisher_credit_score?: number;
  publisher_total_tasks?: number;
  publisher_completion_rate?: number;
  
  // 创作者信息
  creator_id: string;
  creator_phone: string;
  creator_name?: string;
  creator_avatar?: string;
  creator_credit_score?: number;
  creator_total_tasks?: number;
  creator_completion_rate?: number;
  creator_ontime_rate?: number;
  
  // 裁决信息
  resolution?: {
    decision: string;
    reason: string;
    publisher_amount: number;
    creator_amount: number;
    resolved_at: string;
  };
  
  // 沟通记录
  messages: DisputeMessage[];
}

export interface DisputeMessage {
  id: string;
  sender_type: 'admin' | 'publisher' | 'creator';
  content: string;
  attachments?: string[];
  is_internal: boolean;
  created_at: string;
}

export interface UserRestriction {
  id: string;
  user_id: string;
  restriction_type: 'mute' | 'restrict_accept' | 'restrict_publish' | 'ban';
  reason: string;
  duration_hours?: number;
  expires_at?: string;
  is_active: boolean;
  created_by: string;
  created_at: string;
}

export interface UserListItem {
  id: string;
  phone: string;
  nickname: string;
  avatar_url?: string;
  role: string;
  creator_rating: number;
  publisher_rating: number;
  creator_total_tasks: number;
  publisher_total_tasks: number;
  creator_completion_rate: number;
  publisher_completion_rate: number;
  created_at: string;
  updated_at: string;
  has_active_restrictions: boolean;
  total_disputes: number;
}

export interface UserDetail {
  profile: {
    id: string;
    phone: string;
    nickname: string;
    avatar_url?: string;
    bio?: string;
    role: string;
    creator_rating: number;
    publisher_rating: number;
    creator_total_tasks: number;
    publisher_total_tasks: number;
    creator_completion_rate: number;
    publisher_completion_rate: number;
    creator_ontime_rate: number;
    current_tasks_count: number;
    created_at: string;
    updated_at: string;
  };
  financial: {
    balance: number;
    frozen_amount: number;
    total_income: number;
    total_expense: number;
  };
  as_publisher: {
    total_published: number;
    completed: number;
    cancelled: number;
    in_progress: number;
    avg_budget: number;
  };
  as_creator: {
    total_applied: number;
    total_accepted: number;
    completed: number;
    in_progress: number;
    avg_earning: number;
  };
  active_restrictions?: Array<{
    id: string;
    restriction_type: string;
    reason: string;
    duration_hours?: number;
    expires_at?: string;
    created_by: string;
    created_at: string;
  }>;
  disputes?: Array<{
    id: string;
    task_id: string;
    dispute_type: string;
    amount: number;
    status: string;
    role: 'publisher' | 'creator' | 'unknown';
    created_at: string;
    resolved_at?: string;
  }>;
  recent_reviews?: Array<{
    id: string;
    task_id: string;
    rating: number;
    comment?: string;
    role: 'given' | 'received';
    created_at: string;
  }>;
}

export interface DashboardStats {
  today: {
    new_tasks: number;
    completed_tasks: number;
    new_users: number;
    new_publishers: number;
    new_creators: number;
    pending_disputes: number;
    pending_reviews: number;
  };
  users: {
    total_users: number;
    high_credit_creators: number;
  };
  tasks: {
    total_tasks: number;
    active_tasks: number;
    completed_tasks: number;
  };
  finance: {
    total_transaction_amount: number;
    platform_commission: number;
  };
}

export interface TrendData {
  date: string;
  new_users?: number;
  total_users?: number;
  published_tasks?: number;
  completed_tasks?: number;
}

export interface TopCreator {
  user_id: string;
  nickname: string;
  avatar_url?: string;
  credit_score: number;
  completed_tasks: number;
  completion_rate: number;
  average_rating: number;
  total_earnings: number;
}

export interface ContentReview {
  id: string;
  content_type: 'task' | 'work' | 'report';
  content_id: string;
  submitter_id: string;
  submitter_name: string;
  submitter_avatar?: string;
  status: 'pending' | 'approved' | 'rejected';
  content_snapshot: Record<string, unknown>;
  flagged_keywords?: string[];
  review_notes?: string;
  rejection_reason?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
}

export interface ReviewDetail {
  review: {
    id: string;
    content_type: string;
    content_id: string;
    status: string;
    content_snapshot: Record<string, unknown>;
    flagged_keywords?: string[];
    review_notes?: string;
    rejection_reason?: string;
    reviewed_by?: string;
    reviewed_at?: string;
    created_at: string;
  };
  submitter: {
    id: string;
    nickname: string;
    avatar_url?: string;
    phone: string;
    creator_rating: number;
    publisher_rating: number;
  };
  related_content?: {
    id: string;
    title?: string;
    description?: string;
    budget?: number;
    status?: string;
    task_id?: string;
    file_url?: string;
    created_at: string;
  };
}

export interface ReviewStats {
  pending_count: number;
  today_reviewed: number;
  today_approved: number;
  today_rejected: number;
  approval_rate: number;
  by_type: Record<string, {
    pending: number;
    approved: number;
    rejected: number;
  }>;
}

export interface TaskListItem {
  id: string;
  title: string;
  description: string;
  budget: number;
  status: string;
  payment_status: string;
  publisher_id: string;
  publisher_name: string;
  publisher_phone: string;
  selected_creator_id?: string;
  creator_name?: string;
  creator_phone?: string;
  applicants_count: number;
  deadline: string;
  created_at: string;
  updated_at: string;
  is_abnormal: boolean;
}

export interface TaskMonitorDetail {
  task: {
    id: string;
    title: string;
    description: string;
    budget: number;
    status: string;
    payment_status: string;
    video_type: string;
    deadline: string;
    created_at: string;
    updated_at: string;
    completed_at?: string;
    cancelled_at?: string;
    cancel_reason?: string;
  };
  publisher: {
    id: string;
    nickname: string;
    phone: string;
    avatar_url?: string;
    publisher_rating: number;
    publisher_total_tasks: number;
  };
  creator?: {
    id: string;
    nickname: string;
    phone: string;
    avatar_url?: string;
    creator_rating: number;
    creator_total_tasks: number;
  };
  applicants?: Array<{
    id: string;
    creator_id: string;
    creator_name: string;
    creator_phone: string;
    status: string;
    introduction: string;
    created_at: string;
  }>;
  payment_order?: {
    id: string;
    order_no: string;
    amount: number;
    commission: number;
    actual_amount: number;
    status: string;
    created_at: string;
    completed_at?: string;
  };
  works?: Array<{
    id: string;
    file_url: string;
    description: string;
    version: number;
    review_status: string;
    created_at: string;
  }>;
}

export interface AbnormalTask {
  id: string;
  title: string;
  status: string;
  publisher_name: string;
  creator_name?: string;
  deadline: string;
  created_at: string;
  abnormal_reason: string;
}

export interface PaymentOrderItem {
  id: string;
  order_no: string;
  task_id: string;
  task_title: string;
  payer_id: string;
  payer_name: string;
  payee_id?: string;
  payee_name?: string;
  amount: number;
  commission: number;
  actual_amount: number;
  order_type: string;
  status: string;
  created_at: string;
  completed_at?: string;
}

export interface TaskMonitorStats {
  total_tasks: number;
  active_tasks: number;
  abnormal_tasks: number;
  today_completed: number;
  today_cancelled: number;
  total_amount: number;
  today_amount: number;
}

// ==================== 管理员认证 ====================

/**
 * 发送管理员登录验证码
 */
export async function sendAdminSmsCode(mobile: string) {
  const { data, error } = await supabase.rpc('send_admin_sms_code', {
    p_mobile: mobile,
    p_ip_address: null,
  });

  if (error) throw error;
  return data as { success: boolean; message: string; mock_code?: string; expires_in: number };
}

/**
 * 管理员手机验证码登录
 */
export async function adminLoginWithSms(mobile: string, code: string) {
  const { data, error } = await supabase.rpc('admin_login_with_sms', {
    p_mobile: mobile,
    p_code: code,
    p_ip_address: null,
  });

  if (error) throw error;
  return data as { success: boolean; admin: AdminUser };
}

/**
 * 获取管理员信息
 */
export async function getAdminInfo(adminId: string) {
  const { data, error } = await supabase.rpc('get_admin_info', {
    p_admin_id: adminId,
  });

  if (error) throw error;
  return data as AdminUser;
}

/**
 * 检查管理员权限
 */
export async function checkAdminPermission(adminId: string, permission: string) {
  const { data, error } = await supabase.rpc('check_admin_permission', {
    p_admin_id: adminId,
    p_permission: permission,
  });

  if (error) throw error;
  return data as boolean;
}

// ==================== 仪表盘 ====================

/**
 * 获取仪表盘统计数据
 */
export async function getDashboardStats() {
  const adminId = getCurrentAdminId();
  
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats', {
    p_admin_id: adminId
  });

  if (error) throw error;
  return data as DashboardStats;
}

/**
 * 获取用户增长趋势
 */
export async function getUserGrowthTrend(days: number = 7) {
  const { data, error } = await supabase.rpc('get_user_growth_trend', {
    p_days: days,
  });

  if (error) throw error;
  return data as TrendData[];
}

/**
 * 获取任务趋势
 */
export async function getTaskTrend(days: number = 7) {
  const { data, error } = await supabase.rpc('get_task_trend', {
    p_days: days,
  });

  if (error) throw error;
  return data as TrendData[];
}

/**
 * 获取高质量创作者列表
 */
export async function getTopCreators(
  metric: 'credit_score' | 'completion_rate' | 'average_rating' = 'credit_score',
  limit: number = 10
) {
  const { data, error } = await supabase.rpc('get_top_creators', {
    p_metric: metric,
    p_limit: limit,
  });

  if (error) throw error;
  
  // 映射字段名以匹配前端期望的格式
  const mappedData = (data || []).map((item: any) => ({
    user_id: item.user_id,
    nickname: item.nickname || '未设置昵称',
    avatar_url: item.avatar_url,
    credit_score: item.credit_score, // 100分制
    completed_tasks: item.total_completed, // 映射字段名
    completion_rate: item.completion_rate,
    average_rating: item.average_rating,
    total_earnings: 0, // 暂时设为0，后续可以添加
  }));
  
  return mappedData as TopCreator[];
}

// ==================== 纠纷管理 ====================

/**
 * 获取纠纷列表
 */
export async function getDisputesList(params?: {
  status?: string;
  priority?: string;
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_disputes_list', {
    p_status: params?.status || null,
    p_priority: params?.priority || null,
    p_limit: params?.limit || 50,
    p_offset: params?.offset || 0,
  });

  if (error) throw error;
  return data as Dispute[];
}

/**
 * 获取纠纷详情
 */
export async function getDisputeDetail(disputeId: string) {
  const { data, error } = await supabase.rpc('get_dispute_detail', {
    p_dispute_id: disputeId,
  });

  if (error) throw error;
  
  // 扁平化嵌套结构
  const raw = data as any;
  const flatData: DisputeDetail = {
    // 纠纷基本信息
    id: raw.dispute?.id || '',
    task_id: raw.dispute?.task_id || '',
    dispute_type: raw.dispute?.dispute_type || 'other',
    amount: raw.dispute?.amount || 0,
    status: raw.dispute?.status || 'pending',
    priority: raw.dispute?.priority || 'normal',
    publisher_claim: raw.dispute?.publisher_claim || '',
    creator_response: raw.dispute?.creator_response,
    evidence_urls: raw.dispute?.evidence_urls,
    initiated_by: raw.dispute?.initiated_by || 'publisher',
    description: raw.dispute?.publisher_claim || '',
    created_at: raw.dispute?.created_at || new Date().toISOString(),
    resolved_at: raw.dispute?.resolved_at,
    
    // 任务信息
    task_number: raw.task?.task_number,
    task_title: raw.task?.title || '未知任务',
    task_description: raw.task?.description || '',
    task_status: raw.task?.status || '',
    task_budget: raw.task?.budget || 0,
    task_deadline: raw.task?.deadline || '',
    
    // 发布者信息
    publisher_id: raw.publisher?.id || '',
    publisher_phone: raw.publisher?.phone || '未知',
    publisher_name: raw.publisher?.nickname,
    publisher_avatar: raw.publisher?.avatar_url,
    publisher_credit_score: raw.publisher?.credit_score,
    publisher_total_tasks: raw.publisher?.total_tasks,
    publisher_completion_rate: raw.publisher?.completion_rate,
    
    // 创作者信息
    creator_id: raw.creator?.id || '',
    creator_phone: raw.creator?.phone || '未知',
    creator_name: raw.creator?.nickname,
    creator_avatar: raw.creator?.avatar_url,
    creator_credit_score: raw.creator?.credit_score,
    creator_total_tasks: raw.creator?.total_tasks,
    creator_completion_rate: raw.creator?.completion_rate,
    creator_ontime_rate: raw.creator?.ontime_rate,
    
    // 裁决信息
    resolution: raw.dispute?.decision ? {
      decision: raw.dispute.decision,
      reason: raw.dispute.decision_reason || '',
      publisher_amount: raw.dispute.refund_amount || 0,
      creator_amount: raw.dispute.payout_amount || 0,
      resolved_at: raw.dispute.resolved_at || '',
    } : undefined,
    
    // 沟通记录
    messages: (raw.messages || []).map((msg: any) => ({
      id: msg.id,
      sender_type: msg.sender_type,
      content: msg.message || msg.content || '',
      attachments: msg.attachments,
      is_internal: msg.is_internal,
      created_at: msg.created_at,
    })),
  };
  
  return flatData;
}

/**
 * 创建纠纷
 */
export async function createDispute(params: {
  taskId: string;
  publisherId: string;
  creatorId: string;
  disputeType: string;
  amount: number;
  publisherClaim: string;
  evidenceUrls?: string[];
}) {
  const { data, error } = await supabase.rpc('create_dispute', {
    p_task_id: params.taskId,
    p_publisher_id: params.publisherId,
    p_creator_id: params.creatorId,
    p_dispute_type: params.disputeType,
    p_amount: params.amount,
    p_publisher_claim: params.publisherClaim,
    p_evidence_urls: params.evidenceUrls || null,
  });

  if (error) throw error;
  return data as string;
}

/**
 * 裁决纠纷
 */
/**
 * 裁决纠纷
 */
export async function resolveDispute(
  disputeId: string,
  decision: 'refund_publisher' | 'pay_creator' | 'custom_split',
  decisionReason: string,
  publisherAmount: number,
  creatorAmount: number,
  publisherCreditAdjustment: number = 0,
  creatorCreditAdjustment: number = 0
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('resolve_dispute', {
    p_dispute_id: disputeId,
    p_admin_id: adminId,
    p_decision: decision === 'refund_publisher' ? 'support_publisher' : decision === 'pay_creator' ? 'support_creator' : 'compromise',
    p_decision_reason: decisionReason,
    p_refund_amount: publisherAmount,
    p_payout_amount: creatorAmount,
    p_credit_adjustment: (publisherCreditAdjustment !== 0 || creatorCreditAdjustment !== 0) ? {
      publisher_adjustment: publisherCreditAdjustment,
      creator_adjustment: creatorCreditAdjustment,
    } : null,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 添加纠纷消息（简化版）
 */
export async function addDisputeMessage(
  disputeId: string,
  message: string,
  recipient: 'publisher' | 'creator' | 'both'
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase
    .from('dispute_messages')
    .insert({
      dispute_id: disputeId,
      sender_id: adminId,
      sender_type: 'admin',
      message: message,
      recipient: recipient,
      is_internal: false,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * 管理员标记纠纷为无效
 */
export async function markDisputeInvalid(
  disputeId: string,
  reason: string
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('mark_dispute_invalid_by_admin', {
    p_dispute_id: disputeId,
    p_admin_id: adminId,
    p_reason: reason,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 管理员发送任务聊天消息
 * 用于在仲裁页面参与三方沟通
 */
export async function adminSendTaskChatMessage(
  taskId: string,
  message: string,
  receiverId?: string,
  explicitAdminId?: string
) {
  const adminId = explicitAdminId || getCurrentAdminId();

  const { data, error } = await supabase.rpc('admin_send_task_chat_message', {
    p_admin_id: adminId,
    p_task_id: taskId,
    p_message: message,
    p_receiver_id: receiverId || null,
  });

  if (error) throw error;
  return data as string; // 返回聊天消息ID
}

/**
 * 管理员获取任务的所有聊天记录
 * 用于在仲裁页面查看完整的1V1聊天历史
 */
export async function adminGetTaskChats(taskId: string) {
  const { data, error } = await supabase
    .from('task_chats')
    .select(`
      *,
      sender:profiles!task_chats_sender_id_fkey(*)
    `)
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

/**
 * 分配纠纷给管理员
 */
export async function assignDispute(disputeId: string, adminId: string) {
  const { data, error } = await supabase
    .from('disputes')
    .update({ assigned_to: adminId, status: 'in_communication' })
    .eq('id', disputeId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ==================== 用户管理 ====================

/**
 * 获取用户列表（支持搜索和筛选）
 */
export async function getUsersList(params: {
  search?: string;
  role?: string;
  minCredit?: number;
  maxCredit?: number;
  hasRestrictions?: boolean;
  limit?: number;
  offset?: number;
}) {
  const adminId = getCurrentAdminId();
  
  const { data, error } = await supabase.rpc('get_users_list', {
    p_search: params.search || null,
    p_role: params.role || null,
    p_min_credit: params.minCredit || null,
    p_max_credit: params.maxCredit || null,
    p_has_restrictions: params.hasRestrictions ?? null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
    p_admin_id: adminId,
  });

  if (error) throw error;
  
  // 确保评分是数字类型
  const formattedData = (data as any[] || []).map(user => ({
    ...user,
    creator_rating: user.creator_rating ? Number(user.creator_rating) : 0,
    publisher_rating: user.publisher_rating ? Number(user.publisher_rating) : 0,
  }));

  return formattedData as UserListItem[];
}

/**
 * 获取用户详情
 */
export async function getUserDetail(userId: string) {
  const adminId = getCurrentAdminId();
  
  const { data, error } = await supabase.rpc('get_user_detail', {
    p_user_id: userId,
    p_admin_id: adminId,
  });

  if (error) throw error;
  
  const result = data as UserDetail;
  if (result && result.profile) {
    result.profile.creator_rating = result.profile.creator_rating ? Number(result.profile.creator_rating) : 0;
    result.profile.publisher_rating = result.profile.publisher_rating ? Number(result.profile.publisher_rating) : 0;
  }
  
  return result;
}

/**
 * 调整用户信用分
 */
export async function adjustUserCredit(
  userId: string,
  adjustment: number,
  reason: string,
  ratingType: 'creator' | 'publisher' = 'creator'
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('adjust_user_credit', {
    p_user_id: userId,
    p_admin_id: adminId,
    p_adjustment: adjustment,
    p_reason: reason,
    p_rating_type: ratingType,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 发送用户警告（简化版）
 */
export async function sendUserWarning(
  userId: string,
  reason: string,
  warningType: string = 'general'
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('send_user_warning', {
    p_user_id: userId,
    p_admin_id: adminId,
    p_reason: reason,
    p_warning_type: warningType,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 限制用户（简化版）
 */
export async function restrictUser(
  userId: string,
  restrictionType: 'mute' | 'restrict_accept' | 'restrict_publish' | 'ban',
  reason: string,
  durationHours?: number
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('restrict_user', {
    p_user_id: userId,
    p_admin_id: adminId,
    p_restriction_type: restrictionType,
    p_reason: reason,
    p_duration_hours: durationHours || null,
  });

  if (error) throw error;
  return data as string;
}

/**
 * 检查用户限制
 */
export async function checkUserRestrictions(userId: string) {
  const { data, error } = await supabase.rpc('check_user_restrictions', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data as UserRestriction[];
}

/**
 * 解除用户限制
 */
export async function revokeUserRestriction(
  restrictionId: string,
  revokeReason: string
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase
    .from('user_restrictions')
    .update({
      is_active: false,
      revoked_at: new Date().toISOString(),
      revoked_by: adminId,
      revoke_reason: revokeReason,
    })
    .eq('id', restrictionId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ==================== 操作日志 ====================

/**
 * 获取操作日志
 */
export async function getOperationLogs(params?: {
  adminId?: string;
  operationType?: string;
  limit?: number;
  offset?: number;
}) {
  let query = supabase
    .from('admin_operation_logs')
    .select('*, admin_users(username, full_name)')
    .order('created_at', { ascending: false });

  if (params?.adminId) {
    query = query.eq('admin_id', params.adminId);
  }

  if (params?.operationType) {
    query = query.eq('operation_type', params.operationType);
  }

  if (params?.limit) {
    query = query.limit(params.limit);
  }

  if (params?.offset) {
    query = query.range(params.offset, params.offset + (params.limit || 50) - 1);
  }

  const { data, error } = await query;

  if (error) throw error;
  return data;
}

/**
 * 记录操作日志
 */
export async function logOperation(params: {
  adminId: string;
  operationType: string;
  targetType: string;
  targetId?: string;
  operationDetails: Record<string, unknown>;
}) {
  const { data, error } = await supabase
    .from('admin_operation_logs')
    .insert({
      admin_id: params.adminId,
      operation_type: params.operationType,
      target_type: params.targetType,
      target_id: params.targetId || null,
      operation_details: params.operationDetails,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ==================== 内容审核 ====================

/**
 * 获取待审核内容列表
 */
export async function getPendingReviews(params: {
  contentType?: 'task' | 'work' | 'report';
  status?: 'pending' | 'approved' | 'rejected';
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_pending_reviews', {
    p_content_type: params.contentType || null,
    p_status: params.status || 'pending',
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as ContentReview[];
}

/**
 * 获取审核详情
 */
export async function getReviewDetail(reviewId: string) {
  const { data, error } = await supabase.rpc('get_review_detail', {
    p_review_id: reviewId,
  });

  if (error) throw error;
  return data as ReviewDetail;
}

/**
 * 通过审核（简化版）
 */
export async function approveContent(
  reviewId: string,
  notes?: string
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('approve_content', {
    p_review_id: reviewId,
    p_admin_id: adminId,
    p_notes: notes || null,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 驳回审核（简化版）
 */
export async function rejectContent(
  reviewId: string,
  rejectionReason: string,
  notes?: string
) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('reject_content', {
    p_review_id: reviewId,
    p_admin_id: adminId,
    p_rejection_reason: rejectionReason,
    p_notes: notes || null,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 获取审核统计
 */
export async function getReviewStats() {
  const { data, error } = await supabase.rpc('get_review_stats');

  if (error) throw error;
  return data as ReviewStats;
}

// ==================== 任务监控 ====================

/**
 * 获取任务列表
 */
export async function getTasksList(params: {
  status?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_tasks_list', {
    p_status: params.status || null,
    p_search: params.search || null,
    p_start_date: params.startDate || null,
    p_end_date: params.endDate || null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as TaskListItem[];
}

/**
 * 获取任务监控详情
 */
export async function getTaskMonitorDetail(taskId: string) {
  const { data, error } = await supabase.rpc('get_task_monitor_detail', {
    p_task_id: taskId,
  });

  if (error) throw error;
  return data as TaskMonitorDetail;
}

/**
 * 获取异常任务列表
 */
export async function getAbnormalTasks(params: {
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_abnormal_tasks', {
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as AbnormalTask[];
}

/**
 * 获取支付订单列表
 */
export async function getPaymentOrdersList(params: {
  orderType?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_payment_orders_list', {
    p_order_type: params.orderType || null,
    p_status: params.status || null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as PaymentOrderItem[];
}

/**
 * 强制取消任务
 */
export async function forceCancelTask(taskId: string, reason: string) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('force_cancel_task', {
    p_task_id: taskId,
    p_admin_id: adminId,
    p_reason: reason,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 获取任务监控统计
 */
export async function getTaskMonitorStats() {
  const { data, error } = await supabase.rpc('get_task_monitor_stats');

  if (error) throw error;
  return data as TaskMonitorStats;
}

// ==================== 提现管理 ====================

export interface WithdrawalRequest {
  id: string;
  order_no: string;
  user_id: string;
  user_name: string;
  user_phone: string;
  amount: number;
  withdrawal_method: string;
  withdrawal_account: {
    account_type: string;
    account_name: string;
    account_number: string;
    bank_name?: string;
    bank_branch?: string;
  };
  status: string;
  rejection_reason?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
}

export interface WithdrawalStats {
  pending_count: number;
  pending_amount: number;
  today_completed_count: number;
  today_completed_amount: number;
  total_completed_count: number;
  total_completed_amount: number;
}

/**
 * 获取提现申请列表
 */
export async function getWithdrawalRequests(params: {
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const { data, error } = await supabase.rpc('get_withdrawal_requests', {
    p_status: params.status || null,
    p_limit: params.limit || 20,
    p_offset: params.offset || 0,
  });

  if (error) throw error;
  return data as WithdrawalRequest[];
}

/**
 * 审核通过提现
 */
export async function approveWithdrawal(orderId: string) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('approve_withdrawal', {
    p_order_id: orderId,
    p_admin_id: adminId,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 拒绝提现
 */
export async function rejectWithdrawal(orderId: string, reason: string) {
  const adminId = getCurrentAdminId();

  const { data, error } = await supabase.rpc('reject_withdrawal', {
    p_order_id: orderId,
    p_admin_id: adminId,
    p_rejection_reason: reason,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 获取提现统计
 */
export async function getWithdrawalStats() {
  const { data, error } = await supabase.rpc('get_withdrawal_stats');

  if (error) throw error;
  return data as WithdrawalStats;
}

// ==================== 资金总览统计 ====================

export interface FinancialOverviewStats {
  total_managed_funds: number; // 总在管资金
  user_available_balance: number; // 用户可用资金
  task_escrow_amount: number; // 任务担保资金
  withdrawal_frozen_amount: number; // 提现冻结资金
  platform_commission: number; // 平台累计佣金
}

/**
 * 获取资金总览统计
 */
export async function getFinancialOverviewStats() {
  const { data, error } = await supabase.rpc('get_financial_overview_stats');

  if (error) throw error;
  return data as FinancialOverviewStats;
}

// ==================== 提现打款处理 ====================

/**
 * 开始处理提现打款（状态：approved → processing）
 */
export async function processWithdrawalPayout(orderId: string, thirdPartyOrderNo?: string) {
  const { data, error } = await supabase.rpc('process_withdrawal_payout', {
    p_order_id: orderId,
    p_third_party_order_no: thirdPartyOrderNo || null,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 完成提现打款（状态：processing → completed）
 */
export async function completeWithdrawalPayout(orderId: string, callbackData?: any) {
  const { data, error } = await supabase.rpc('complete_withdrawal_payout', {
    p_order_id: orderId,
    p_callback_data: callbackData || null,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 提现打款失败（状态：processing/approved → failed）
 */
export async function failWithdrawalPayout(orderId: string, failureReason: string, callbackData?: any) {
  const { data, error } = await supabase.rpc('fail_withdrawal_payout', {
    p_order_id: orderId,
    p_failure_reason: failureReason,
    p_callback_data: callbackData || null,
  });

  if (error) throw error;
  return data as boolean;
}

// ==================== 异常订单查询 ====================

export interface StuckWithdrawalOrder {
  id: string;
  order_no: string;
  user_id: string;
  amount: number;
  status: string;
  third_party_order_no: string | null;
  created_at: string;
  updated_at: string;
  stuck_duration_minutes: number;
}

/**
 * 查询长时间处于打款中状态的异常订单
 */
export async function getStuckWithdrawalOrders(timeoutMinutes: number = 30) {
  const { data, error } = await supabase.rpc('get_stuck_withdrawal_orders', {
    p_timeout_minutes: timeoutMinutes,
  });

  if (error) throw error;
  return data as StuckWithdrawalOrder[];
}

// ==================== 管理员财务查询函数 ====================

/**
 * 获取当前登录的管理员ID（从 localStorage）
 * 用于财务相关的管理员操作
 */
function getCurrentAdminIdForFinancial(): string | null {
  const adminUser = localStorage.getItem('admin_user');
  if (!adminUser) {
    return null;
  }
  try {
    const admin = JSON.parse(adminUser);
    // 新的管理员认证系统使用 user_id
    return admin.user_id || null;
  } catch (error) {
    return null;
  }
}

/**
 * 管理员获取用户虚拟账户（绕过RLS）
 */
export async function adminGetUserAccount(userId: string) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_account', {
    p_user_id: userId,
    p_admin_id: adminId
  });

  if (error) {
    console.error('管理员获取用户账户失败:', error);
    throw error;
  }

  return data;
}

/**
 * 管理员获取用户支付订单（绕过RLS）
 */
export async function adminGetUserPaymentOrders(
  userId: string,
  limit: number = 50,
  offset: number = 0
) {
  const adminId = getCurrentAdminIdForFinancial();
  
  // 参数顺序必须与数据库函数定义一致：p_user_id, p_admin_id, p_limit, p_offset
  const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
    p_user_id: userId,
    p_admin_id: adminId,
    p_limit: limit,
    p_offset: offset
  });

  if (error) {
    console.error('管理员获取用户支付订单失败:', error);
    throw error;
  }

  return data || [];
}

/**
 * 管理员获取用户财务统计（绕过RLS）
 */
export async function adminGetUserFinancialStats(userId: string) {
  const adminId = getCurrentAdminIdForFinancial();
  
  const { data, error } = await supabase.rpc('admin_get_user_financial_stats', {
    p_user_id: userId,
    p_admin_id: adminId
  });

  if (error) {
    console.error('管理员获取用户财务统计失败:', error);
    throw error;
  }

  return data;
}

