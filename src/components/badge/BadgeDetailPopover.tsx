// 徽章详情弹窗组件
import { Building2, ShoppingCart, Video, Coins, Heart, LucideIcon } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface BadgeDetailPopoverProps {
  zoneType: string;
  level: number;
  totalExp: number;
  nextLevelExp: number | null;
  title: string;
  children: React.ReactNode;
}

// 专区图标映射
const ZONE_ICONS: Record<string, LucideIcon> = {
  enterprise: Building2,
  ecommerce: ShoppingCart,
  douyin: Video,
  short_video: Video,
  budget_100: Coins,
  budget: Coins,
  free: Heart,
};

// 专区名称映射
const ZONE_NAMES: Record<string, string> = {
  enterprise: '企业',
  ecommerce: '电商',
  douyin: '抖音',
  short_video: '短视频',
  budget_100: '百元',
  budget: '百元',
  free: '免费',
};

// 专区彩色图标颜色
const ZONE_COLORS: Record<string, string> = {
  enterprise: 'text-blue-500',
  ecommerce: 'text-purple-500',
  douyin: 'text-pink-500',
  short_video: 'text-pink-500',
  budget_100: 'text-amber-500',
  budget: 'text-amber-500',
  free: 'text-emerald-500',
};

// 等级颜色
const LEVEL_COLORS: Record<number, string> = {
  1: 'text-blue-600',
  2: 'text-blue-600',
  3: 'text-purple-600',
  4: 'text-yellow-600',
};

// 下一等级称号映射
const NEXT_LEVEL_TITLES: Record<string, Record<number, string>> = {
  enterprise: {
    1: '达人',
    2: '专家',
    3: '大师',
  },
  ecommerce: {
    1: '达人',
    2: '专家',
    3: '大师',
  },
  douyin: {
    1: '达人',
    2: '专家',
    3: '大师',
  },
  short_video: {
    1: '达人',
    2: '专家',
    3: '大师',
  },
  budget_100: {
    1: '剪约能手',
    2: '剪约达人',
    3: '剪约王牌',
  },
  budget: {
    1: '剪约能手',
    2: '剪约达人',
    3: '剪约王牌',
  },
  free: {
    1: '练功房侠客',
    2: '练功房高手',
    3: '练功房宗师',
  },
};

export default function BadgeDetailPopover({
  zoneType,
  level,
  totalExp,
  nextLevelExp,
  title,
  children,
}: BadgeDetailPopoverProps) {
  const Icon = ZONE_ICONS[zoneType];
  const zoneName = ZONE_NAMES[zoneType];
  const zoneColor = ZONE_COLORS[zoneType];
  const levelColor = LEVEL_COLORS[level] || 'text-gray-600';

  const progress = nextLevelExp ? (totalExp / nextLevelExp) * 100 : 100;
  const remainingExp = nextLevelExp ? nextLevelExp - totalExp : 0;
  const nextLevelTitle = NEXT_LEVEL_TITLES[zoneType]?.[level];

  return (
    <Popover>
      <PopoverTrigger asChild>
        {children}
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="space-y-4">
          {/* 徽章图标及名称 */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
              {Icon && <Icon className={cn('w-7 h-7', zoneColor)} />}
            </div>
            <div>
              <div className="font-medium">{zoneName}{title}</div>
              <div className={cn('text-sm', levelColor)}>等级：LV.{level}</div>
            </div>
          </div>

          {/* 经验进度 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">经验值</span>
              <span className="font-medium">
                {totalExp.toFixed(0)}{nextLevelExp ? `/${nextLevelExp}` : ''}
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>

          {/* 下一等级提示 */}
          {nextLevelExp && nextLevelTitle && (
            <div className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <span>下一级：{nextLevelTitle}</span>
                <span className="font-medium text-foreground">
                  还需 {remainingExp.toFixed(0)} 经验
                </span>
              </div>
            </div>
          )}

          {/* 满级提示 */}
          {!nextLevelExp && (
            <div className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg text-center">
              🎉 已达到最高等级
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
