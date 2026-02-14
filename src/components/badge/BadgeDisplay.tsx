// 徽章展示组件（图标化版本）
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Award } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { useAuth } from '@/contexts/AuthContext';
import BadgeIcon from './BadgeIcon';
import BadgeDetailPopover from './BadgeDetailPopover';

interface BadgeData {
  zone_type: string;
  total_exp: number;
  current_level: number;
  title: string;
  next_level_exp: number | null;
}

interface UserBadges {
  professional: BadgeData[];
  community: BadgeData[];
}

interface BadgeDisplayProps {
  userId: string;
  compact?: boolean; // 紧凑模式，用于申请者列表等场景
}

// 所有专区定义（只包含实际使用的专区类型）
const ALL_PROFESSIONAL_ZONES = ['enterprise', 'ecommerce', 'douyin'];
const ALL_COMMUNITY_ZONES = ['budget_100', 'free'];

const ZONE_DEFAULT_TITLES: Record<string, string> = {
  enterprise: '新手',
  ecommerce: '新手',
  douyin: '新手',
  short_video: '新手',
  budget_100: '剪约新星',
  budget: '剪约新星',
  free: '练功房新人',
};

export default function BadgeDisplay({ userId, compact = false }: BadgeDisplayProps) {
  const { user } = useAuth();
  const [badges, setBadges] = useState<UserBadges | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 判断是否是自己的主页
  const isOwnProfile = user?.id === userId;

  useEffect(() => {
    fetchBadges();
  }, [userId]);

  const fetchBadges = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('get_user_badges', { p_user_id: userId });

      if (error) throw error;

      setBadges(data);
    } catch (error) {
      console.error('获取徽章失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 构建完整的徽章列表（包括未点亮的）
  const buildCompleteBadgeList = () => {
    const professionalBadges = ALL_PROFESSIONAL_ZONES.map(zone => {
      const existing = badges?.professional?.find(b => b.zone_type === zone);
      return existing || {
        zone_type: zone,
        total_exp: 0,
        current_level: 0, // 0表示未点亮
        title: ZONE_DEFAULT_TITLES[zone],
        next_level_exp: null,
      };
    });

    const communityBadges = ALL_COMMUNITY_ZONES.map(zone => {
      const existing = badges?.community?.find(b => b.zone_type === zone);
      return existing || {
        zone_type: zone,
        total_exp: 0,
        current_level: 0, // 0表示未点亮
        title: ZONE_DEFAULT_TITLES[zone],
        next_level_exp: null,
      };
    });

    return { professional: professionalBadges, community: communityBadges };
  };

  if (loading) {
    return (
      <div className="text-sm text-muted-foreground">加载徽章中...</div>
    );
  }

  // 如果是他人主页或紧凑模式，只显示已点亮的徽章（current_level > 0）
  if (!isOwnProfile || compact) {
    const displayProfessional = badges?.professional?.filter(b => b.current_level > 0) || [];
    const displayCommunity = badges?.community?.filter(b => b.current_level > 0) || [];

    if (!displayProfessional.length && !displayCommunity.length) {
      if (compact) {
        return <div className="text-sm text-muted-foreground">暂无徽章</div>;
      }
      return <div className="text-sm text-muted-foreground">该用户暂无徽章</div>;
    }

    // 紧凑模式：横向排列图标
    if (compact) {
      return (
        <div className="flex flex-wrap gap-2">
          {displayProfessional.map((badge) => (
            <BadgeDetailPopover
              key={badge.zone_type}
              zoneType={badge.zone_type}
              level={badge.current_level}
              totalExp={badge.total_exp}
              nextLevelExp={badge.next_level_exp}
              title={badge.title}
            >
              <div>
                <BadgeIcon
                  zoneType={badge.zone_type}
                  level={badge.current_level}
                  totalExp={badge.total_exp}
                  nextLevelExp={badge.next_level_exp}
                  title={badge.title}
                  className="scale-90"
                />
              </div>
            </BadgeDetailPopover>
          ))}
          {displayCommunity.map((badge) => (
            <BadgeDetailPopover
              key={badge.zone_type}
              zoneType={badge.zone_type}
              level={badge.current_level}
              totalExp={badge.total_exp}
              nextLevelExp={badge.next_level_exp}
              title={badge.title}
            >
              <div>
                <BadgeIcon
                  zoneType={badge.zone_type}
                  level={badge.current_level}
                  totalExp={badge.total_exp}
                  nextLevelExp={badge.next_level_exp}
                  title={badge.title}
                  className="scale-90"
                />
              </div>
            </BadgeDetailPopover>
          ))}
        </div>
      );
    }

    // 完整模式（他人主页）：卡片展示
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="w-5 h-5" />
            专区徽章
          </CardTitle>
          <CardDescription>
            该用户在以下专区获得的徽章
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {displayProfessional.length > 0 && (
            <div>
              <h3 className="text-sm font-medium mb-3">【专项能力】</h3>
              <div className="flex flex-wrap gap-2">
                {displayProfessional.map((badge) => (
                  <BadgeDetailPopover
                    key={badge.zone_type}
                    zoneType={badge.zone_type}
                    level={badge.current_level}
                    totalExp={badge.total_exp}
                    nextLevelExp={badge.next_level_exp}
                    title={badge.title}
                  >
                    <div>
                      <BadgeIcon
                        zoneType={badge.zone_type}
                        level={badge.current_level}
                        totalExp={badge.total_exp}
                        nextLevelExp={badge.next_level_exp}
                        title={badge.title}
                      />
                    </div>
                  </BadgeDetailPopover>
                ))}
              </div>
            </div>
          )}

          {displayCommunity.length > 0 && (
            <div>
              <h3 className="text-sm font-medium mb-3">【社区之星】</h3>
              <div className="flex flex-wrap gap-2">
                {displayCommunity.map((badge) => (
                  <BadgeDetailPopover
                    key={badge.zone_type}
                    zoneType={badge.zone_type}
                    level={badge.current_level}
                    totalExp={badge.total_exp}
                    nextLevelExp={badge.next_level_exp}
                    title={badge.title}
                  >
                    <div>
                      <BadgeIcon
                        zoneType={badge.zone_type}
                        level={badge.current_level}
                        totalExp={badge.total_exp}
                        nextLevelExp={badge.next_level_exp}
                        title={badge.title}
                      />
                    </div>
                  </BadgeDetailPopover>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // 自己的主页：显示所有专区（包括未点亮的）
  const completeBadges = buildCompleteBadgeList();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Award className="w-5 h-5" />
          专区徽章
        </CardTitle>
        <CardDescription>
          完成任务点亮徽章，提升等级
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 统一提示：未点亮徽章说明 */}
        {(completeBadges.professional.some(b => b.current_level === 0) || 
          completeBadges.community.some(b => b.current_level === 0)) && (
          <div className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg">
            💡 完成对应专区的首个任务即可点亮徽章，点击已点亮的徽章可查看详情
          </div>
        )}

        {/* 专项能力徽章 */}
        <div>
          <h3 className="text-sm font-medium mb-3">【专项能力】</h3>
          <div className="flex flex-wrap gap-2">
            {completeBadges.professional.map((badge) => {
              const isUnlocked = badge.current_level === 0;
              
              if (isUnlocked) {
                // 未点亮：不可点击
                return (
                  <BadgeIcon
                    key={badge.zone_type}
                    zoneType={badge.zone_type}
                    level={badge.current_level}
                  />
                );
              }

              // 已点亮：可点击查看详情
              return (
                <BadgeDetailPopover
                  key={badge.zone_type}
                  zoneType={badge.zone_type}
                  level={badge.current_level}
                  totalExp={badge.total_exp}
                  nextLevelExp={badge.next_level_exp}
                  title={badge.title}
                >
                  <div>
                    <BadgeIcon
                      zoneType={badge.zone_type}
                      level={badge.current_level}
                      totalExp={badge.total_exp}
                      nextLevelExp={badge.next_level_exp}
                      title={badge.title}
                    />
                  </div>
                </BadgeDetailPopover>
              );
            })}
          </div>
        </div>

        {/* 社区之星徽章 */}
        <div>
          <h3 className="text-sm font-medium mb-3">【社区之星】</h3>
          <div className="flex flex-wrap gap-2">
            {completeBadges.community.map((badge) => {
              const isUnlocked = badge.current_level === 0;
              
              if (isUnlocked) {
                // 未点亮：不可点击
                return (
                  <BadgeIcon
                    key={badge.zone_type}
                    zoneType={badge.zone_type}
                    level={badge.current_level}
                  />
                );
              }

              // 已点亮：可点击查看详情
              return (
                <BadgeDetailPopover
                  key={badge.zone_type}
                  zoneType={badge.zone_type}
                  level={badge.current_level}
                  totalExp={badge.total_exp}
                  nextLevelExp={badge.next_level_exp}
                  title={badge.title}
                >
                  <div>
                    <BadgeIcon
                      zoneType={badge.zone_type}
                      level={badge.current_level}
                      totalExp={badge.total_exp}
                      nextLevelExp={badge.next_level_exp}
                      title={badge.title}
                    />
                  </div>
                </BadgeDetailPopover>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
