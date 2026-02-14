/**
 * 钱包相关API
 */
import { supabase } from '@/db/supabase';

// ==================== 提现账户管理 ====================

export interface WithdrawalAccount {
  id: string;
  account_type: 'bank_card' | 'alipay' | 'wechat';
  account_name: string;
  account_number: string; // 脱敏后的账号
  bank_name?: string;
  bank_branch?: string;
  is_default: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface WithdrawalConfig {
  min_amount: number;
  max_amount: number;
  daily_limit: number;
  fee_rate: number;
  min_fee: number;
  require_manual_review: boolean;
}

/**
 * 获取用户提现账户列表
 */
export async function getUserWithdrawalAccounts(userId: string) {
  const { data, error } = await supabase.rpc('get_user_withdrawal_accounts', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data as WithdrawalAccount[];
}

/**
 * 添加提现账户
 */
export async function addWithdrawalAccount(params: {
  userId: string;
  accountType: 'bank_card' | 'alipay' | 'wechat';
  accountName: string;
  accountNumber: string;
  bankName?: string;
  bankBranch?: string;
  isDefault?: boolean;
}) {
  const { data, error } = await supabase.rpc('add_withdrawal_account', {
    p_user_id: params.userId,
    p_account_type: params.accountType,
    p_account_name: params.accountName,
    p_account_number: params.accountNumber,
    p_bank_name: params.bankName || null,
    p_bank_branch: params.bankBranch || null,
    p_is_default: params.isDefault || false,
  });

  if (error) throw error;
  return data as string; // 返回账户ID
}

/**
 * 删除提现账户
 */
export async function deleteWithdrawalAccount(userId: string, accountId: string) {
  const { data, error } = await supabase.rpc('delete_withdrawal_account', {
    p_user_id: userId,
    p_account_id: accountId,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 设置默认提现账户
 */
export async function setDefaultWithdrawalAccount(userId: string, accountId: string) {
  const { data, error } = await supabase.rpc('set_default_withdrawal_account', {
    p_user_id: userId,
    p_account_id: accountId,
  });

  if (error) throw error;
  return data as boolean;
}

// ==================== 提现申请 ====================

/**
 * 创建提现申请
 */
export async function createWithdrawal(params: {
  userId: string;
  accountId: string;
  amount: number;
}) {
  const { data, error } = await supabase.rpc('create_withdrawal', {
    p_user_id: params.userId,
    p_account_id: params.accountId,
    p_amount: params.amount,
  });

  if (error) throw error;
  return data as string; // 返回订单ID
}

/**
 * 取消提现申请
 */
export async function cancelWithdrawal(orderId: string, userId: string) {
  const { data, error } = await supabase.rpc('cancel_withdrawal', {
    p_order_id: orderId,
    p_user_id: userId,
  });

  if (error) throw error;
  return data as boolean;
}

/**
 * 获取提现配置
 */
export async function getWithdrawalConfig() {
  const { data, error } = await supabase
    .from('withdrawal_config')
    .select('*')
    .limit(1)
    .single();

  if (error) throw error;
  return data as WithdrawalConfig;
}

/**
 * 获取用户提现历史
 */
export async function getUserWithdrawalHistory(userId: string) {
  const { data, error } = await supabase
    .from('payment_orders')
    .select('*')
    .eq('payer_id', userId)
    .eq('order_type', 'withdrawal')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;
  return data;
}
