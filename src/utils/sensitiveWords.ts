// 敏感词过滤系统

// 敏感词库
const SENSITIVE_WORDS = {
  // 联系方式相关
  contact: [
    '微信', 'VX', 'vx', 'V信', 'v信', '威信', '薇信', 'weixin', 'wechat',
    'QQ', 'qq', '扣扣', 'ＱＱ', 'ｑｑ',
    '电话', '手机', '号码', 'tel', 'phone', '联系方式',
    '加我', '找我', '私聊', '私信', '加好友',
    '企鹅', '鹅', '扣', '薇', '威',
  ],
  
  // 竞品平台
  competitors: [
    '闲鱼', '淘宝', '猪八戒', '威客', '猪八戒网',
    '一品威客', 'fiverr', 'upwork', '自由职业',
    '其他平台', '别的平台', '外面接',
  ],
  
  // 竞价词汇
  bidding: [
    '更便宜', '便宜', '低价', '降价', '打折',
    '元接', '块接', '￥', '¥', '价格',
    '我来做', '我接', '我能做', '找我做',
    '报价', '出价', '竞价', '预算',
    '多少钱', '收费', '费用', '成本',
  ],
  
  // 引流词汇
  diversion: [
    '外链', '链接', 'http', 'https', 'www',
    '.com', '.cn', '.net', '.org',
    '点击', '访问', '进入', '查看',
  ],
};

// 将所有敏感词合并为一个数组
const ALL_SENSITIVE_WORDS = [
  ...SENSITIVE_WORDS.contact,
  ...SENSITIVE_WORDS.competitors,
  ...SENSITIVE_WORDS.bidding,
  ...SENSITIVE_WORDS.diversion,
];

/**
 * 检查文本是否包含敏感词
 * @param text 待检查的文本
 * @returns 包含的敏感词数组，如果没有则返回空数组
 */
export function detectSensitiveWords(text: string): string[] {
  if (!text) return [];
  
  const foundWords: string[] = [];
  const lowerText = text.toLowerCase();
  
  for (const word of ALL_SENSITIVE_WORDS) {
    const lowerWord = word.toLowerCase();
    if (lowerText.includes(lowerWord)) {
      foundWords.push(word);
    }
  }
  
  return foundWords;
}

/**
 * 检查文本是否包含数字（可能是联系方式）
 * @param text 待检查的文本
 * @returns 是否包含连续的数字
 */
export function containsPhoneNumber(text: string): boolean {
  // 检查是否包含6位以上连续数字（可能是电话号码）
  const phonePattern = /\d{6,}/;
  return phonePattern.test(text);
}

/**
 * 检查文本是否包含邮箱
 * @param text 待检查的文本
 * @returns 是否包含邮箱
 */
export function containsEmail(text: string): boolean {
  const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  return emailPattern.test(text);
}

/**
 * 综合检查文本是否违规
 * @param text 待检查的文本
 * @returns 检查结果
 */
export function checkContent(text: string): {
  isValid: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  
  // 检查敏感词
  const sensitiveWords = detectSensitiveWords(text);
  if (sensitiveWords.length > 0) {
    reasons.push(`包含敏感词：${sensitiveWords.slice(0, 3).join('、')}${sensitiveWords.length > 3 ? '等' : ''}`);
  }
  
  // 检查电话号码
  if (containsPhoneNumber(text)) {
    reasons.push('包含疑似联系方式（连续数字）');
  }
  
  // 检查邮箱
  if (containsEmail(text)) {
    reasons.push('包含邮箱地址');
  }
  
  return {
    isValid: reasons.length === 0,
    reasons,
  };
}

/**
 * 获取快捷标签建议
 */
export function getQuickTags(): string[] {
  return [
    '需求澄清',
    '时间协商',
    '素材问题',
    '风格确认',
    '技术细节',
    '交付方式',
  ];
}

/**
 * 获取输入提示文本
 */
export function getInputPlaceholder(): string {
  return '请围绕任务需求、素材、时间等进行提问，严禁讨论价格、预算或留下联系方式';
}

/**
 * 获取规则提示文本
 */
export function getRulesText(): string {
  return '问答区规则：1. 仅限讨论任务需求相关问题 2. 严禁讨论价格和预算 3. 严禁留下任何联系方式 4. 违规将被禁言并扣除信用分';
}
