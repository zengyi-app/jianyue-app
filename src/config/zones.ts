import type { ZoneType } from '@/types/types';

// 专区配置接口
export interface ZoneConfig {
  id: ZoneType;
  name: string;
  icon: string;
  color: string;
  description: string;
  shortDesc: string;
  budgetRange: {
    min: number;
    max: number;
  };
  extraFields?: {
    name: string;
    label: string;
    type: 'text' | 'textarea' | 'select';
    placeholder: string;
    required: boolean;
    options?: string[];
  }[];
  tips?: string[];
}

// 专区配置
export const zoneConfigs: Record<ZoneType, ZoneConfig> = {
  douyin: {
    id: 'douyin',
    name: '短视频专区',
    icon: '📱',
    color: 'from-pink-500 to-red-500',
    description: '专注各大短视频平台的视频制作，包括剧情、口播、产品展示等各类短视频',
    shortDesc: '短视频制作',
    budgetRange: {
      min: 100,
      max: 999999, // 取消上限
    },
    extraFields: [
      {
        name: 'platform_account',
        label: '平台账号',
        type: 'text',
        placeholder: '请输入您的平台账号（选填）',
        required: false,
      },
    ],
    tips: [
      '💡 建议上传参考视频，让创作者更好理解您的需求',
      '💡 清晰描述视频时长、风格、目标受众等信息',
    ],
  },
  ecommerce: {
    id: 'ecommerce',
    name: '电商专区',
    icon: '🛒',
    color: 'from-orange-500 to-yellow-500',
    description: '电商产品视频制作，包括产品展示、使用教程、买家秀等',
    shortDesc: '电商产品视频',
    budgetRange: {
      min: 200,
      max: 999999, // 取消上限
    },
    extraFields: [
      {
        name: 'product_type',
        label: '产品类型',
        type: 'text',
        placeholder: '请输入产品类型（如：美妆、服装、数码等）',
        required: true,
      },
      {
        name: 'platform',
        label: '电商平台',
        type: 'select',
        placeholder: '请选择电商平台',
        required: false,
        options: ['淘宝', '京东', '拼多多', '抖音小店', '快手小店', '其他'],
      },
    ],
    tips: [
      '💡 提供产品图片或实物视频有助于创作者更好展示',
      '💡 明确视频用途（主图视频、详情页视频、推广视频等）',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: '企业专区',
    icon: '🏢',
    color: 'from-blue-500 to-cyan-500',
    description: '面向企业客户的高端视频制作服务，承接商单大单，提供专业品质保障',
    shortDesc: '企业商单大单专区',
    budgetRange: {
      min: 500,
      max: 999999, // 取消上限
    },
    extraFields: [
      {
        name: 'company_name',
        label: '公司名称',
        type: 'text',
        placeholder: '请输入公司名称',
        required: true,
      },
    ],
    tips: [
      '💡 企业专区专注高品质商单，预算500元起',
      '💡 提供企业VI、Logo等素材有助于保持品牌一致性',
      '💡 明确视频的目标受众和传播渠道，便于创作者精准制作',
      '💡 大额订单可与创作者协商分期交付和验收',
    ],
  },
  budget_100: {
    id: 'budget_100',
    name: '百元专区',
    icon: '💰',
    color: 'from-green-500 to-emerald-500',
    description: '100元以内的视频任务，适合简单的视频制作需求',
    shortDesc: '100元以内任务',
    budgetRange: {
      min: 10,
      max: 100,
    },
    tips: [
      '💡 预算有限，建议降低视频复杂度和时长要求',
      '💡 可以选择新手创作者，性价比更高',
    ],
  },
  free: {
    id: 'free',
    name: '免费专区',
    icon: '🎁',
    color: 'from-purple-500 to-pink-500',
    description: '免费互助视频制作，适合学习交流、作品集积累等场景',
    shortDesc: '免费互助制作',
    budgetRange: {
      min: 0,
      max: 0,
    },
    extraFields: [
      {
        name: 'exchange_type',
        label: '互助方式',
        type: 'select',
        placeholder: '请选择互助方式',
        required: false,
        options: ['作品集积累', '学习交流', '互相帮助', '公益项目', '其他'],
      },
    ],
    tips: [
      '💡 免费任务建议降低要求，给创作者更多创作空间',
      '💡 可以提供素材或参考，降低创作者的工作量',
      '💡 完成后记得给创作者好评，鼓励互助精神',
    ],
  },
};

// 获取专区配置
export const getZoneConfig = (zoneType: ZoneType): ZoneConfig => {
  return zoneConfigs[zoneType];
};

// 获取所有专区列表
export const getAllZones = (): ZoneConfig[] => {
  return Object.values(zoneConfigs);
};

// 验证预算是否符合专区要求
export const validateBudgetForZone = (budget: number, zoneType: ZoneType): boolean => {
  const config = getZoneConfig(zoneType);
  // 对于有上限的专区（百元专区、免费专区），验证上下限
  // 对于无上限的专区（短视频、电商、企业），只验证下限
  if (config.budgetRange.max >= 999999) {
    return budget >= config.budgetRange.min;
  }
  return budget >= config.budgetRange.min && budget <= config.budgetRange.max;
};

// 根据预算推荐专区
export const recommendZoneByBudget = (budget: number): ZoneType => {
  if (budget === 0) return 'free';
  if (budget <= 100) return 'budget_100';
  if (budget >= 500) return 'enterprise';
  return 'douyin';
};
