// 徽章图标组件
import { Building2, ShoppingCart, Video, Coins, Heart, LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BadgeIconProps {
  zoneType: string;
  level: number; // 0表示未点亮
  totalExp?: number;
  nextLevelExp?: number | null;
  title?: string;
  onClick?: () => void;
  className?: string;
}

// 专区图标映射（只包含实际使用的专区类型）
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

// 专区彩色图标颜色（点亮状态）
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

export default function BadgeIcon({
  zoneType,
  level,
  totalExp,
  nextLevelExp,
  title,
  onClick,
  className,
}: BadgeIconProps) {
  const Icon = ZONE_ICONS[zoneType];
  const isUnlocked = level === 0;
  const zoneName = ZONE_NAMES[zoneType];
  const zoneColor = ZONE_COLORS[zoneType];
  const levelColor = LEVEL_COLORS[level] || 'text-gray-600';

  if (!Icon) return null;

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-1 p-2 rounded-lg transition-all',
        !isUnlocked && 'cursor-pointer hover:bg-muted/50',
        className
      )}
      onClick={!isUnlocked ? onClick : undefined}
      title={!isUnlocked ? `点击查看${zoneName}专区徽章详情` : undefined}
    >
      {/* 图标 */}
      <div className={cn(
        'w-12 h-12 rounded-full flex items-center justify-center',
        isUnlocked ? 'bg-gray-100 dark:bg-gray-800' : 'bg-muted'
      )}>
        <Icon
          className={cn(
            'w-7 h-7',
            isUnlocked ? 'text-gray-400' : zoneColor
          )}
        />
      </div>

      {/* 等级文字 */}
      <div className="text-xs font-medium">
        {isUnlocked ? (
          <span className="text-gray-400">--</span>
        ) : (
          <span className={levelColor}>LV.{level}</span>
        )}
      </div>

      {/* 专区名称（可选） */}
      {zoneName && (
        <div className="text-xs text-muted-foreground">
          {zoneName}
        </div>
      )}
    </div>
  );
}
