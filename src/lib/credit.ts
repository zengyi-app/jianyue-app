// 信用系统工具函数
import { CreditLevel, CreditLevelInfo } from '@/types/types';

// 信用等级配置
export const CREDIT_LEVELS: CreditLevelInfo[] = [
  {
    level: 'outstanding',
    label: '卓越',
    description: '行业翘楚，平台顶尖用户，享有最高优先级和专属特权',
    color: 'bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-white border-0',
    minScore: 95,
    maxScore: 100,
  },
  {
    level: 'excellent',
    label: '优秀',
    description: '平台标杆，享有专属标识，在竞标中脱颖而出',
    color: 'bg-gradient-to-r from-purple-500 to-pink-500 text-white border-0',
    minScore: 90,
    maxScore: 94,
  },
  {
    level: 'good',
    label: '良好',
    description: '可靠能手，备受雇主信任',
    color: 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white border-0',
    minScore: 80,
    maxScore: 89,
  },
  {
    level: 'average',
    label: '中等',
    description: '稳定伙伴，拥有不错的接单机会',
    color: 'bg-gradient-to-r from-green-500 to-emerald-500 text-white border-0',
    minScore: 70,
    maxScore: 79,
  },
  {
    level: 'poor',
    label: '及格',
    description: '新人起步，请继续加油积累',
    color: 'bg-gradient-to-r from-yellow-500 to-orange-500 text-white border-0',
    minScore: 60,
    maxScore: 69,
  },
  {
    level: 'bad',
    label: '较差',
    description: '需要改进，建议提升服务质量',
    color: 'bg-gradient-to-r from-red-500 to-rose-500 text-white border-0',
    minScore: 0,
    maxScore: 59,
  },
];

/**
 * 根据信用分获取等级信息
 */
export function getCreditLevel(score: number): CreditLevelInfo {
  const level = CREDIT_LEVELS.find(
    (l) => score >= l.minScore && score <= l.maxScore
  );
  return level || CREDIT_LEVELS[CREDIT_LEVELS.length - 1];
}

/**
 * 判断是否为好评（4星或5星）
 */
export function isGoodRating(rating: number): boolean {
  return rating >= 4;
}

/**
 * 判断是否为差评（1星或2星）
 */
export function isBadRating(rating: number): boolean {
  return rating <= 2;
}

/**
 * 获取评分对应的星星显示
 */
export function getRatingStars(rating: number): string {
  const fullStars = '⭐'.repeat(rating);
  const emptyStars = '☆'.repeat(5 - rating);
  return fullStars + emptyStars;
}

/**
 * 获取评分对应的描述
 */
export function getRatingLabel(rating: number): string {
  const labels: Record<number, string> = {
    5: '非常满意',
    4: '满意',
    3: '一般',
    2: '不满意',
    1: '非常不满意',
  };
  return labels[rating] || '未评价';
}

/**
 * 计算任务数因子（前10个任务权重逐渐增加）
 */
export function getTaskCountFactor(completedTasks: number): number {
  return Math.min(1, completedTasks / 10);
}

/**
 * 计算创作者综合分
 */
export function calculateCreatorScore(
  completionRate: number,
  ontimeRate: number,
  ratingRate: number,
  completedTasks: number,
  penalties: number = 0
): number {
  const BASE_SCORE = 80;
  const BASE_COMPLETION_RATE = 80;
  const BASE_ONTIME_RATE = 85;
  const BASE_RATING_RATE = 80;

  const taskFactor = getTaskCountFactor(completedTasks);

  const completionContribution = (completionRate - BASE_COMPLETION_RATE) * 0.4 * taskFactor;
  const ontimeContribution = (ontimeRate - BASE_ONTIME_RATE) * 0.3 * taskFactor;
  const ratingContribution = (ratingRate - BASE_RATING_RATE) * 0.3 * taskFactor;

  const score = BASE_SCORE + completionContribution + ontimeContribution + ratingContribution - penalties;

  return Math.round(Math.max(0, Math.min(100, score)));
}

/**
 * 计算发布者综合分
 */
export function calculatePublisherScore(
  completionRate: number,
  ratingRate: number,
  completedTasks: number,
  penalties: number = 0
): number {
  const BASE_SCORE = 80;
  const BASE_COMPLETION_RATE = 80;
  const BASE_RATING_RATE = 80;

  const taskFactor = getTaskCountFactor(completedTasks);

  const completionContribution = (completionRate - BASE_COMPLETION_RATE) * 0.6 * taskFactor;
  const ratingContribution = (ratingRate - BASE_RATING_RATE) * 0.4 * taskFactor;

  const score = BASE_SCORE + completionContribution + ratingContribution - penalties;

  return Math.round(Math.max(0, Math.min(100, score)));
}

/**
 * 计算惩罚分数
 */
export function calculatePenalty(
  badRatings: { rating: number }[],
  overtimeCount: number = 0,
  cancelCount: number = 0,
  role: 'creator' | 'publisher' = 'creator'
): number {
  let penalty = 0;

  // 差评惩罚
  badRatings.forEach((r) => {
    if (r.rating === 1) penalty += 5;
    if (r.rating === 2) penalty += 2;
  });

  // 超时惩罚
  penalty += overtimeCount * 3;

  // 取消惩罚
  if (role === 'creator') {
    penalty += cancelCount * 10;
  } else {
    penalty += cancelCount * 5;
  }

  return penalty;
}

/**
 * 计算加分
 */
export function calculateBonus(
  consecutiveGoodRatings: number,
  consecutiveOntimeDeliveries: number
): number {
  let bonus = 0;

  // 连续好评奖励
  if (consecutiveGoodRatings >= 10) {
    bonus += 10;
  } else if (consecutiveGoodRatings >= 5) {
    bonus += 5;
  }

  // 连续按时交付奖励
  if (consecutiveOntimeDeliveries >= 5) {
    bonus += 5;
  }

  return bonus;
}
