// 虚拟支付系统API
import { supabase } from './supabase';
import type { 
  VirtualAccount, 
  PaymentOrder, 
  PaymentOrderWithUsers,
  EscrowRecord, 
  SettlementLog 
} from '@/types/types';

// =====================================================
// 账户管理
// =====================================================

/**
 * 获取用户虚拟账户信息
 */
export async function getUserAccount(userId: string): Promise<VirtualAccount> {
  const { data, error } = await supabase.rpc('get_user_account', {
    p_user_id: userId
  });

  if (error) {
    console.error('获取账户信息失败:', error);
    throw error;
  }

  return data as VirtualAccount;
}

/**
 * 虚拟充值（测试用）
 */
export async function virtualRecharge(userId: string, amount: number) {
  const { data, error } = await supabase.rpc('virtual_recharge', {
    p_user_id: userId,
    p_amount: amount
  });

  if (error) {
    console.error('充值失败:', error);
    throw error;
  }

  return data;
}

// =====================================================
// 任务支付流程
// =====================================================

/**
 * 发布任务并支付（冻结资金）
 */
export async function taskPaymentDeposit(
  taskId: string,
  payerId: string,
  amount: number
) {
  const { data, error } = await supabase.rpc('task_payment_deposit', {
    p_task_id: taskId,
    p_payer_id: payerId,
    p_amount: amount
  });

  if (error) {
    console.error('任务支付失败:', error);
    throw error;
  }

  return data;
}

/**
 * 任务完成结算（解冻并支付给创作者）
 */
export async function taskPaymentSettle(taskId: string, payeeId: string) {
  const { data, error } = await supabase.rpc('task_payment_settle', {
    p_task_id: taskId,
    p_payee_id: payeeId
  });

  if (error) {
    console.error('任务结算失败:', error);
    throw error;
  }

  return data;
}

/**
 * 任务取消退款（解冻并退回发布者）
 */
export async function taskPaymentRefund(taskId: string) {
  const { data, error } = await supabase.rpc('task_payment_refund', {
    p_task_id: taskId
  });

  if (error) {
    console.error('任务退款失败:', error);
    throw error;
  }

  return data;
}

// =====================================================
// 查询功能
// =====================================================

/**
 * 获取用户的支付订单列表
 */
export async function getUserPaymentOrders(
  userId: string,
  limit = 20,
  offset = 0
): Promise<PaymentOrder[]> {
  const { data, error } = await supabase
    .from('payment_orders')
    .select('*')
    .or(`payer_id.eq.${userId},payee_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    console.error('获取支付订单失败:', error);
    throw error;
  }

  return data || [];
}

/**
 * 获取用户的支付订单列表（带用户信息）
 */
export async function getUserPaymentOrdersWithUsers(
  userId: string,
  limit = 20,
  offset = 0
): Promise<PaymentOrderWithUsers[]> {
  // 先获取订单列表
  const { data: orders, error: ordersError } = await supabase
    .from('payment_orders')
    .select('*')
    .or(`payer_id.eq.${userId},payee_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (ordersError) {
    console.error('获取支付订单失败:', ordersError);
    throw ordersError;
  }

  if (!orders || orders.length === 0) {
    return [];
  }

  // 收集所有需要查询的用户ID
  const userIds = new Set<string>();
  const taskIds = new Set<string>();

  orders.forEach(order => {
    if (order.payer_id) userIds.add(order.payer_id);
    if (order.payee_id) userIds.add(order.payee_id);
    if (order.task_id) taskIds.add(order.task_id);
  });

  // 批量查询用户信息
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, nickname, phone, avatar_url')
    .in('id', Array.from(userIds));

  // 批量查询任务信息
  const { data: tasks } = await supabase
    .from('tasks')
    .select('id, title, task_number')
    .in('id', Array.from(taskIds));

  // 构建用户和任务的映射
  const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);
  const taskMap = new Map(tasks?.map(t => [t.id, t]) || []);

  // 组装完整数据
  const ordersWithUsers: PaymentOrderWithUsers[] = orders.map(order => ({
    ...order,
    payer: order.payer_id ? profileMap.get(order.payer_id) : undefined,
    payee: order.payee_id ? profileMap.get(order.payee_id) : undefined,
    task: order.task_id ? taskMap.get(order.task_id) : undefined,
  }));

  return ordersWithUsers;
}

/**
 * 获取任务的担保记录
 */
export async function getTaskEscrowRecord(taskId: string): Promise<EscrowRecord | null> {
  const { data, error } = await supabase
    .from('escrow_records')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('获取担保记录失败:', error);
    throw error;
  }

  return data;
}

/**
 * 获取用户的财务统计数据
 */
export async function getUserFinancialStats(userId: string) {
  // 获取账户基本信息
  const account = await getUserAccount(userId);

  // 1. 获取累计充值 (payer_id 是用户自己，用户是付款方)
  const { data: rechargeOrders } = await supabase
    .from('payment_orders')
    .select('amount')
    .eq('payer_id', userId)
    .eq('order_type', 'recharge')
    .eq('status', 'completed');

  const totalRecharge = rechargeOrders?.reduce((sum, order) => sum + Number(order.amount), 0) || 0;

  // 2. 获取累计收益 (作为创作者收款)
  const { data: incomeOrders } = await supabase
    .from('payment_orders')
    .select('amount')
    .eq('payee_id', userId)
    .eq('order_type', 'payment')
    .eq('status', 'completed');

  const totalEarnings = incomeOrders?.reduce((sum, order) => sum + Number(order.amount), 0) || 0;

  // 3. 获取累计提现 (作为付款方扣除余额)
  const { data: withdrawalOrders } = await supabase
    .from('payment_orders')
    .select('amount')
    .eq('payer_id', userId)
    .eq('order_type', 'withdrawal')
    .eq('status', 'completed');

  const totalWithdrawal = withdrawalOrders?.reduce((sum, order) => sum + Number(order.amount), 0) || 0;

  // 4. 获取所有任务支付订单（用于计算实际消费）
  const { data: depositOrders } = await supabase
    .from('payment_orders')
    .select('amount, task_id')
    .eq('payer_id', userId)
    .eq('order_type', 'deposit')
    .eq('status', 'completed');

  // 5. 获取所有退款订单 (作为收款方退回余额)
  const { data: refundOrders } = await supabase
    .from('payment_orders')
    .select('amount, task_id')
    .eq('payee_id', userId)
    .eq('order_type', 'refund')
    .eq('status', 'completed');

  // 计算累计退款
  const totalRefund = refundOrders?.reduce((sum, order) => sum + Number(order.amount), 0) || 0;

  // 构建已退款任务ID集合
  const refundedTaskIds = new Set(refundOrders?.map(order => order.task_id).filter(Boolean) || []);

  // 计算实际消费：排除已退款的任务支付
  const actualExpense = depositOrders?.reduce((sum, order) => {
    // 如果该任务已退款，不计入实际消费
    if (order.task_id && refundedTaskIds.has(order.task_id)) {
      return sum;
    }
    return sum + Number(order.amount);
  }, 0) || 0;

  // 6. 获取累计佣金 (从结算日志获取)
  const { data: settlementLogs } = await supabase
    .from('settlement_logs')
    .select('commission_amount')
    .eq('recipient_id', userId);

  const totalCommission = settlementLogs?.reduce((sum, log) => sum + Number(log.commission_amount), 0) || 0;

  return {
    balance: account?.balance || 0,
    frozenAmount: account?.frozen_amount || 0,
    totalRecharge,
    actualExpense,
    totalRefund,
    totalEarnings,
    totalWithdrawal,
    totalCommission
  };
}

/**
 * 获取用户的结算日志
 */
export async function getUserSettlementLogs(
  userId: string,
  limit = 20,
  offset = 0
): Promise<SettlementLog[]> {
  const { data, error } = await supabase
    .from('settlement_logs')
    .select('*')
    .eq('recipient_id', userId)
    .order('settled_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    console.error('获取结算日志失败:', error);
    throw error;
  }

  return data || [];
}

/**
 * 获取任务的支付状态
 */
export async function getTaskPaymentStatus(taskId: string) {
  const { data, error } = await supabase
    .from('tasks')
    .select('payment_status, budget')
    .eq('id', taskId)
    .maybeSingle();

  if (error) {
    console.error('获取任务支付状态失败:', error);
    throw error;
  }

  return data;
}
