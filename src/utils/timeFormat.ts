// 格式化约定完成时间
export function formatCompletionTime(hours: number): string {
  if (hours < 24) {
    return `${hours}小时`;
  } else if (hours < 168) {
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    if (remainingHours === 0) {
      return `${days}天`;
    }
    return `${days}天${remainingHours}小时`;
  } else if (hours % 168 === 0) {
    const weeks = hours / 168;
    return `${weeks}周`;
  } else {
    const weeks = Math.floor(hours / 168);
    const remainingDays = Math.floor((hours % 168) / 24);
    if (remainingDays === 0) {
      return `${weeks}周`;
    }
    return `${weeks}周${remainingDays}天`;
  }
}
