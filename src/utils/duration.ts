/**
 * 时长格式化工具函数
 */

/**
 * 将秒数转换为易读的时长格式
 * @param seconds 秒数
 * @returns 格式化后的时长字符串（如：45秒、2分钟、1小时30分钟）
 */
export function formatDurationSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) {
    return '未设置';
  }

  // 小于60秒，显示秒
  if (seconds < 60) {
    return `${seconds}秒`;
  }

  // 小于3600秒（1小时），显示分钟
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    
    // 如果是整分钟，只显示分钟
    if (remainingSeconds === 0) {
      return `${minutes}分钟`;
    }
    // 否则显示分钟和秒
    return `${minutes}分${remainingSeconds}秒`;
  }

  // 大于等于3600秒，显示小时和分钟
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (minutes === 0) {
    return `${hours}小时`;
  }
  return `${hours}小时${minutes}分钟`;
}

/**
 * 将时长文本转换为秒数（用于旧数据兼容）
 * @param lengthText 时长文本（如：30秒以内、1-2分钟）
 * @returns 秒数（取范围中间值）
 */
export function convertTargetLengthToSeconds(lengthText: string): number {
  switch (lengthText) {
    case '30秒以内':
      return 30;
    case '1-2分钟':
      return 90; // 1.5分钟
    case '2-5分钟':
      return 210; // 3.5分钟
    case '5-10分钟':
      return 450; // 7.5分钟
    case '10分钟以上':
      return 600; // 10分钟
    default:
      return 60; // 默认1分钟
  }
}

/**
 * 验证时长秒数是否在合理范围内
 * @param seconds 秒数
 * @returns 是否有效
 */
export function validateDurationSeconds(seconds: number): boolean {
  // 范围：1秒 - 86400秒（24小时）
  return seconds >= 1 && seconds <= 86400;
}

/**
 * 将自定义输入转换为秒数
 * @param value 数值
 * @param unit 单位（秒/分钟）
 * @returns 总秒数
 */
export function convertCustomDurationToSeconds(value: number, unit: '秒' | '分钟'): number {
  if (unit === '秒') {
    return value;
  }
  // 分钟转秒
  return value * 60;
}
