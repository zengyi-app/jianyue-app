/**
 * 金额工具函数
 * 
 * 核心原则：
 * 1. 数据库存储：整数（分）
 * 2. API 传输：整数（分）
 * 3. 前端展示：字符串（元，保留两位小数）
 * 4. 前端输入：字符串，提交时转换为整数（分）
 */

/**
 * 元转分：将元（字符串或数字）转换为分（整数）
 * @param yuan 金额（元），可以是字符串或数字
 * @returns 金额（分），整数
 * @example
 * yuanToFen('180') => 18000
 * yuanToFen('180.50') => 18050
 * yuanToFen(180) => 18000
 */
export function yuanToFen(yuan: string | number): number {
  const yuanStr = typeof yuan === 'number' ? yuan.toString() : yuan;
  const yuanNum = parseFloat(yuanStr);
  
  if (isNaN(yuanNum)) {
    throw new Error('无效的金额格式');
  }
  
  // 先乘以100，然后四舍五入取整
  return Math.round(yuanNum * 100);
}

/**
 * 分转元：将分（整数）转换为元（字符串，保留两位小数）
 * @param fen 金额（分），整数
 * @returns 金额（元），字符串，保留两位小数
 * @example
 * fenToYuan(18000) => '180.00'
 * fenToYuan(18050) => '180.50'
 * fenToYuan(1) => '0.01'
 */
export function fenToYuan(fen: number): string {
  if (!Number.isInteger(fen)) {
    console.warn('金额（分）应该是整数，已自动取整');
    fen = Math.round(fen);
  }
  
  // 整数除法，避免浮点数精度问题
  const yuan = fen / 100;
  return yuan.toFixed(2);
}

/**
 * 格式化金额显示：将分（整数）格式化为带货币符号的字符串
 * @param fen 金额（分），整数
 * @param showSymbol 是否显示货币符号，默认 true
 * @returns 格式化后的金额字符串
 * @example
 * formatMoney(18000) => '¥180.00'
 * formatMoney(18050, false) => '180.50'
 */
export function formatMoney(fen: number, showSymbol: boolean = true): string {
  const yuan = fenToYuan(fen);
  return showSymbol ? `¥${yuan}` : yuan;
}

/**
 * 金额加法：两个分（整数）相加
 * @param fen1 金额1（分）
 * @param fen2 金额2（分）
 * @returns 相加后的金额（分）
 * @example
 * addMoney(18000, 5000) => 23000
 */
export function addMoney(fen1: number, fen2: number): number {
  return Math.round(fen1) + Math.round(fen2);
}

/**
 * 金额减法：两个分（整数）相减
 * @param fen1 金额1（分）
 * @param fen2 金额2（分）
 * @returns 相减后的金额（分）
 * @example
 * subtractMoney(18000, 5000) => 13000
 */
export function subtractMoney(fen1: number, fen2: number): number {
  return Math.round(fen1) - Math.round(fen2);
}

/**
 * 金额乘法：金额（分）乘以倍数
 * @param fen 金额（分）
 * @param multiplier 倍数
 * @returns 相乘后的金额（分）
 * @example
 * multiplyMoney(18000, 0.05) => 900 (计算5%佣金)
 */
export function multiplyMoney(fen: number, multiplier: number): number {
  return Math.round(Math.round(fen) * multiplier);
}

/**
 * 金额比较：比较两个金额的大小
 * @param fen1 金额1（分）
 * @param fen2 金额2（分）
 * @returns 1: fen1 > fen2, 0: fen1 === fen2, -1: fen1 < fen2
 */
export function compareMoney(fen1: number, fen2: number): number {
  const diff = Math.round(fen1) - Math.round(fen2);
  if (diff > 0) return 1;
  if (diff < 0) return -1;
  return 0;
}

/**
 * 验证金额输入：检查用户输入的金额是否有效
 * @param input 用户输入的字符串
 * @returns 是否有效
 */
export function isValidMoneyInput(input: string): boolean {
  // 允许的格式：整数或最多两位小数
  const regex = /^\d+(\.\d{1,2})?$/;
  return regex.test(input);
}

/**
 * 金额输入过滤：过滤用户输入，只保留有效字符
 * @param input 用户输入的字符串
 * @returns 过滤后的字符串
 */
export function filterMoneyInput(input: string): string {
  // 只保留数字和小数点
  let filtered = input.replace(/[^\d.]/g, '');
  
  // 确保只有一个小数点
  const parts = filtered.split('.');
  if (parts.length > 2) {
    filtered = parts[0] + '.' + parts.slice(1).join('');
  }
  
  // 限制小数点后最多两位
  if (parts.length === 2 && parts[1].length > 2) {
    filtered = parts[0] + '.' + parts[1].substring(0, 2);
  }
  
  return filtered;
}
