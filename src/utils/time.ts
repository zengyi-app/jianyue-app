/**
 * 时间工具函数
 */

/**
 * 格式化截止时间，显示友好的文本
 * @param deadline 截止时间（ISO字符串或Date对象）
 * @returns 格式化后的文本，例如："12月25日 14:30（剩余5小时）"
 */
export function formatDeadline(deadline: string | Date): string {
  const deadlineDate = typeof deadline === 'string' ? new Date(deadline) : deadline;
  const now = new Date();
  
  // 计算剩余时间（毫秒）
  const remainingMs = deadlineDate.getTime() - now.getTime();
  
  // 格式化日期时间
  const dateStr = deadlineDate.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  
  // 如果已过期
  if (remainingMs <= 0) {
    return `${dateStr}（已截止）`;
  }
  
  // 计算剩余时间
  const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60));
  const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
  
  // 格式化剩余时间
  let remainingText = '';
  if (remainingHours > 0) {
    remainingText = `剩余${remainingHours}小时`;
    if (remainingMinutes > 0) {
      remainingText += `${remainingMinutes}分钟`;
    }
  } else if (remainingMinutes > 0) {
    remainingText = `剩余${remainingMinutes}分钟`;
  } else {
    remainingText = '即将截止';
  }
  
  return `${dateStr}（${remainingText}）`;
}

/**
 * 格式化截止时间（简短版本），只显示剩余时间
 * @param deadline 截止时间（ISO字符串或Date对象）
 * @returns 格式化后的文本，例如："剩余5小时"
 */
export function formatDeadlineShort(deadline: string | Date): string {
  const deadlineDate = typeof deadline === 'string' ? new Date(deadline) : deadline;
  const now = new Date();
  
  // 计算剩余时间（毫秒）
  const remainingMs = deadlineDate.getTime() - now.getTime();
  
  // 如果已过期
  if (remainingMs <= 0) {
    return '已截止';
  }
  
  // 计算剩余时间
  const remainingHours = Math.floor(remainingMs / (1000 * 60 * 60));
  const remainingMinutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));
  
  // 格式化剩余时间
  if (remainingHours > 0) {
    return `剩余${remainingHours}小时`;
  } else if (remainingMinutes > 0) {
    return `剩余${remainingMinutes}分钟`;
  } else {
    return '即将截止';
  }
}

/**
 * 计算剩余小时数
 * @param deadline 截止时间（ISO字符串或Date对象）
 * @returns 剩余小时数（向下取整），如果已过期返回0
 */
export function getRemainingHours(deadline: string | Date): number {
  const deadlineDate = typeof deadline === 'string' ? new Date(deadline) : deadline;
  const now = new Date();
  
  // 计算剩余时间（毫秒）
  const remainingMs = deadlineDate.getTime() - now.getTime();
  
  // 如果已过期
  if (remainingMs <= 0) {
    return 0;
  }
  
  // 返回剩余小时数（向下取整）
  return Math.floor(remainingMs / (1000 * 60 * 60));
}

/**
 * 判断是否即将截止（剩余时间少于24小时）
 * @param deadline 截止时间（ISO字符串或Date对象）
 * @returns 是否即将截止
 */
export function isDeadlineSoon(deadline: string | Date): boolean {
  const remainingHours = getRemainingHours(deadline);
  return remainingHours > 0 && remainingHours < 24;
}

/**
 * 判断是否已截止
 * @param deadline 截止时间（ISO字符串或Date对象）
 * @returns 是否已截止
 */
export function isDeadlinePassed(deadline: string | Date): boolean {
  const deadlineDate = typeof deadline === 'string' ? new Date(deadline) : deadline;
  const now = new Date();
  return deadlineDate.getTime() <= now.getTime();
}
