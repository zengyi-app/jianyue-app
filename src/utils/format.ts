// 格式化工具函数

/**
 * 隐藏电话号码中间部分
 * @param phone 电话号码
 * @returns 格式化后的电话号码（如：138****5678）
 */
export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return '未知';
  
  // 去除所有非数字字符
  const cleaned = phone.replace(/\D/g, '');
  
  // 如果是11位手机号
  if (cleaned.length === 11) {
    return `${cleaned.slice(0, 3)}****${cleaned.slice(7)}`;
  }
  
  // 如果是其他长度的号码
  if (cleaned.length > 6) {
    const start = cleaned.slice(0, 3);
    const end = cleaned.slice(-4);
    return `${start}****${end}`;
  }
  
  // 如果号码太短，只显示前3位
  if (cleaned.length > 0) {
    return `${cleaned.slice(0, Math.min(3, cleaned.length))}****`;
  }
  
  return '未知';
}

/**
 * 格式化用户显示名称
 * @param nickname 用户昵称
 * @param phone 用户电话
 * @returns 格式化后的显示名称
 */
export function formatUserDisplayName(
  nickname: string | null | undefined,
  phone: string | null | undefined
): string {
  // 如果有昵称，直接返回昵称
  if (nickname && nickname.trim()) {
    return nickname;
  }
  
  // 如果没有昵称，返回部分隐藏的电话号码
  if (phone) {
    return maskPhoneNumber(phone);
  }
  
  // 如果都没有，返回默认值
  return '未命名用户';
}

/**
 * 格式化金额显示
 * @param amount 金额
 * @returns 格式化后的金额字符串
 */
export function formatAmount(amount: number): string {
  return `¥${amount.toFixed(2)}`;
}

/**
 * 格式化日期显示
 * @param date 日期字符串或Date对象
 * @returns 格式化后的日期字符串
 */
export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 格式化日期时间显示
 * @param date 日期字符串或Date对象
 * @returns 格式化后的日期时间字符串
 */
export function formatDateTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

/**
 * 格式化相对时间显示
 * @param date 日期字符串或Date对象
 * @returns 格式化后的相对时间字符串（如：刚刚、5分钟前、2小时前）
 */
export function formatRelativeTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (seconds < 60) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  
  return formatDate(d);
}
