/**
 * 任务仲裁API
 */
import { supabase } from '@/db/supabase';

// ==================== 类型定义 ====================

export type DisputeType = 
  // 发布者视角的争议类型
  | 'quality_issue'        // 质量问题
  | 'delivery_delay'       // 交付延迟
  | 'requirement_mismatch' // 需求不符
  | 'communication_issue'  // 沟通问题
  | 'other'                // 其他
  // 创作者视角的争议类型
  | 'publisher_unresponsive'        // 对方失联，任务无法推进
  | 'frequent_requirement_changes'  // 对方频繁变更或增加需求
  | 'unreasonable_rejection'        // 对方无合理理由拒绝验收
  | 'extra_work_demand'             // 对方要求合同外的免费工作
  | 'publisher_violation';          // 对方存在违规行为

export type DisputeStage = 
  | 'in_progress'                  // 进行中（对应任务状态：in_progress）
  | 'pending_review'               // 待验收（对应任务状态：submitted）
  | 'pending_confirm_received'     // 待确认收到（暂未使用）
  | 'pending_confirm_completed';   // 待确认完成（暂未使用）

export type DisputeStatus = 
  | 'pending'           // 待处理
  | 'in_communication'  // 沟通中
  | 'awaiting_decision' // 等待裁决
  | 'resolved'          // 已解决
  | 'closed'            // 已关闭
  | 'cancelled';        // 已撤销

export interface TaskDisputeContext {
  task: {
    id: string;
    title: string;
    description: string;
    budget: number;
    task_type: string;
    deadline: string;
    status: string;
    reference_videos?: string[];
    reference_links?: string[];
    created_at: string;
    matched_at?: string;
    submitted_at?: string;
    completed_at?: string;
    revision_count: number;
  };
  publisher: {
    id: string;
    username: string;
    avatar_url?: string;
    credit_score: number;
    completed_tasks: number;
  };
  creator: {
    id: string;
    username: string;
    avatar_url?: string;
    credit_score: number;
    completed_tasks: number;
  };
  escrow?: {
    amount: number;
    status: string;
    frozen_at: string;
  };
  payment?: {
    order_no: string;
    amount: number;
    status: string;
    created_at: string;
  };
  dispute_info: {
    initiator_role: 'publisher' | 'creator';
    dispute_stage: DisputeStage;
    dispute_type: DisputeType;
    submitted_at: string;
  };
}

export interface TaskDispute {
  id: string;
  dispute_type: DisputeType;
  status: DisputeStatus;
  priority: string;
  initiator_role: 'publisher' | 'creator';
  dispute_stage: DisputeStage;
  publisher_claim: string;
  creator_response?: string;
  evidence_urls?: string[];
  decision?: string;
  decision_reason?: string;
  created_at: string;
  resolved_at?: string;
}

export interface CanApplyDisputeResult {
  can_apply: boolean;
  reason: string;
  task_status?: string;
  user_role?: 'publisher' | 'creator';
  existing_dispute_id?: string; // 如果已有仲裁，返回仲裁ID
}

// ==================== API函数 ====================

/**
 * 创建任务仲裁申请
 */
export async function createTaskDispute(params: {
  taskId: string;
  userId: string;
  disputeType: DisputeType;
  disputeStage: DisputeStage;
  claim: string;
  evidenceUrls?: string[];
}) {
  const { data, error } = await supabase.rpc('create_task_dispute', {
    p_task_id: params.taskId,
    p_user_id: params.userId,
    p_dispute_type: params.disputeType,
    p_dispute_stage: params.disputeStage,
    p_claim: params.claim,
    p_evidence_urls: params.evidenceUrls || null,
  });

  if (error) throw error;
  return data as string; // 返回 dispute_id
}

/**
 * 获取任务的仲裁历史
 */
export async function getTaskDisputes(taskId: string) {
  const { data, error } = await supabase.rpc('get_task_disputes', {
    p_task_id: taskId,
  });

  if (error) throw error;
  return data as TaskDispute[];
}

/**
 * 检查任务是否可以申请仲裁
 */
export async function canApplyDispute(taskId: string, userId: string) {
  const { data, error } = await supabase.rpc('can_apply_dispute', {
    p_task_id: taskId,
    p_user_id: userId,
  });

  if (error) throw error;
  return data as CanApplyDisputeResult;
}

/**
 * 获取争议类型的显示文本
 */
export function getDisputeTypeText(type: DisputeType): string {
  const typeMap: Record<DisputeType, string> = {
    // 发布者视角
    quality_issue: '质量问题',
    delivery_delay: '交付延迟',
    requirement_mismatch: '需求不符',
    communication_issue: '沟通问题',
    other: '其他问题',
    // 创作者视角
    publisher_unresponsive: '对方失联，任务无法推进',
    frequent_requirement_changes: '对方频繁变更或增加需求',
    unreasonable_rejection: '对方无合理理由拒绝验收',
    extra_work_demand: '对方要求合同外的免费工作',
    publisher_violation: '对方存在违规行为',
  };
  return typeMap[type] || type;
}

/**
 * 获取争议阶段的显示文本
 */
export function getDisputeStageText(stage: DisputeStage): string {
  const stageMap: Record<DisputeStage, string> = {
    in_progress: '任务进行中',
    pending_review: '作品待验收',
    pending_confirm_received: '待确认收到',
    pending_confirm_completed: '待确认完成',
  };
  return stageMap[stage] || stage;
}

/**
 * 获取争议状态的显示文本
 */
export function getDisputeStatusText(status: DisputeStatus): string {
  const statusMap: Record<DisputeStatus, string> = {
    pending: '待处理',
    in_communication: '沟通中',
    awaiting_decision: '等待裁决',
    resolved: '已解决',
    closed: '已关闭',
    cancelled: '已撤销',
  };
  return statusMap[status] || status;
}

/**
 * 用户主动撤销仲裁申请
 */
export async function cancelDisputeByUser(disputeId: string, userId: string) {
  const { data, error } = await supabase.rpc('cancel_dispute_by_user', {
    p_dispute_id: disputeId,
    p_user_id: userId,
  });

  if (error) throw error;
  return data as boolean;
}
