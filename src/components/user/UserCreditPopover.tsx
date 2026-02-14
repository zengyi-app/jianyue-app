import { useState, useEffect } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import BadgeDisplay from '@/components/badge/BadgeDisplay';
import { cn } from "@/lib/utils";
import { getProfileWithCredit } from '@/db/api';
import { formatUserDisplayName } from '@/utils/format';
import type { ProfileWithCredit } from '@/types/types';
import { toast } from 'sonner';
import { 
  User, 
  Star, 
  CheckCircle2, 
  Clock, 
  Briefcase,
  TrendingUp,
  X,
  Award
} from 'lucide-react';
import { getCreditLevel } from '@/lib/credit';

interface UserCreditPopoverProps {
  userId: string;
  children: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  role?: 'creator' | 'publisher' | 'both'; // 显示哪种信用信息
}

export default function UserCreditPopover({ 
  userId, 
  children, 
  side = 'right',
  align = 'start',
  role = 'both'
}: UserCreditPopoverProps) {
  const [profile, setProfile] = useState<ProfileWithCredit | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open && !profile) {
      loadProfile();
    }
  }, [open]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const data = await getProfileWithCredit(userId);
      setProfile(data);
    } catch (error) {
      console.error('加载用户信息失败:', error);
      toast.error('加载用户信息失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children}
      </PopoverTrigger>
      <PopoverContent 
        className="w-[calc(100vw-4rem)] max-w-sm p-0 max-h-[80vh] flex flex-col" 
        side={side} 
        align="end"
        sideOffset={8}
        onClick={(e) => e.stopPropagation()}
      >
        {loading ? (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-3">
              <Skeleton className="w-12 h-12 rounded-full bg-muted" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-24 bg-muted" />
                <Skeleton className="h-3 w-32 bg-muted" />
              </div>
            </div>
            <Skeleton className="h-20 w-full bg-muted" />
            <Skeleton className="h-16 w-full bg-muted" />
          </div>
        ) : profile ? (
          <div className="flex flex-col min-h-0">
            {/* 可滚动内容区域 */}
            <div className="overflow-y-auto flex-1 space-y-4">
            {/* 用户基本信息 */}
            <div className="p-4 pb-0">
              <div className="flex items-start gap-3">
                <Avatar className="w-12 h-12">
                  <AvatarImage src={profile.avatar_url} />
                  <AvatarFallback>
                    <User className="w-6 h-6" />
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-lg truncate">
                    {formatUserDisplayName(profile.nickname, profile.phone)}
                  </div>
                  {profile.bio && (
                    <div className="text-sm text-muted-foreground line-clamp-2 mt-1 italic">
                      "{profile.bio}"
                    </div>
                  )}
                </div>
                {/* 关闭按钮 */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 hover:bg-muted"
                  onClick={() => setOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* 信用数据 */}
            <div className="px-4 space-y-4 pb-4">
              {/* 发布者信用：直接调用主页风格 */}
              {(role === 'publisher' || (role === 'both' && profile.credit_score && profile.credit_score.total_tasks_published > 0)) && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-primary" />
                      发布者信用档案
                    </div>
                    {profile.credit_score && (
                      <div className={cn("text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-secondary/20", getCreditLevel(profile.credit_score.publisher_score || 80).color)}>
                        {getCreditLevel(profile.credit_score.publisher_score || 80).label}
                      </div>
                    )}
                  </div>

                  {profile.credit_score && profile.credit_score.total_tasks_published > 0 ? (
                    <>
                      {/* 分数圆环 */}
                      <div className="flex items-center justify-center py-2">
                        <div className="relative w-24 h-24">
                          <svg className="w-24 h-24 transform -rotate-90">
                            <circle cx="48" cy="48" r="42" stroke="currentColor" strokeWidth="6" fill="none" className="text-muted" />
                            <circle cx="48" cy="48" r="42" stroke="currentColor" strokeWidth="6" fill="none" strokeDasharray={`${((profile.credit_score.publisher_score || 80) / 100) * 263.89} 263.89`} className="text-primary" strokeLinecap="round" />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-black text-primary">{profile.credit_score.publisher_score || 80}</span>
                            <span className="text-[10px] text-muted-foreground font-bold">信用分</span>
                          </div>
                        </div>
                      </div>

                      {/* 核心指标 */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-muted/30 p-2.5 rounded-xl border border-border/50 text-center space-y-1">
                          <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground font-bold">
                            <CheckCircle2 className="w-3 h-3 text-green-500" />
                            <span>完成率</span>
                          </div>
                          <div className="text-lg font-black">{parseFloat(String(profile.credit_score.publisher_completion_rate || 0)).toFixed(0)}%</div>
                        </div>
                        <div className="bg-muted/30 p-2.5 rounded-xl border border-border/50 text-center space-y-1">
                          <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground font-bold">
                            <Award className="w-3 h-3 text-amber-500" />
                            <span>好评率</span>
                          </div>
                          <div className="text-lg font-black">{parseFloat(String(profile.credit_score.publisher_rating_rate || 0)).toFixed(0)}%</div>
                        </div>
                      </div>

                      {/* 统计网格 */}
                      <div className="grid grid-cols-3 gap-2 py-3 border-t border-dashed">
                        <div className="text-center space-y-0.5">
                          <div className="text-sm font-black tabular-nums">{profile.credit_score.total_tasks_published}</div>
                          <div className="text-[10px] text-muted-foreground font-medium">累计发布</div>
                        </div>
                        <div className="text-center space-y-0.5 border-x">
                          <div className="text-sm font-black tabular-nums">
                            {Math.round((parseFloat(String(profile.credit_score.publisher_completion_rate || 0)) / 100) * profile.credit_score.total_tasks_published)}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-medium">成功结案</div>
                        </div>
                        <div className="text-center space-y-0.5">
                          <div className="text-sm font-black tabular-nums">{profile.credit_score.publisher_good_reviews}</div>
                          <div className="text-[10px] text-muted-foreground font-medium">获得好评</div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="bg-muted/20 rounded-xl p-8 text-center">
                      <Briefcase className="w-12 h-12 mx-auto mb-3 opacity-20" />
                      <p className="text-sm text-muted-foreground font-medium">暂无发布任务记录</p>
                      <p className="text-[10px] text-muted-foreground/60 mt-1">该用户尚未在平台发布过任务</p>
                    </div>
                  )}
                </div>
              )}

              {/* 只有在 role 为 creator 或 both 时才显示创作者信用（简化版） */}
              {(role === 'creator' || (role === 'both' && profile.credit_score && profile.credit_score.total_tasks_taken > 0 && profile.credit_score.total_tasks_published === 0)) && (
                <div className="space-y-3 pt-2">
                   <div className="flex items-center justify-between border-b pb-2">
                    <div className="text-sm font-bold flex items-center gap-1.5">
                      <Star className="w-4 h-4 text-amber-500" />
                      创作者信用
                    </div>
                  </div>
                  {profile.credit_score && profile.credit_score.total_tasks_taken > 0 ? (
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold">{parseFloat(String(profile.credit_score.creator_completion_rate || 0)).toFixed(0)}%</div>
                        <div className="text-[10px] text-muted-foreground">完成率</div>
                      </div>
                      <div className="space-y-0.5 border-x">
                        <div className="text-sm font-bold">{parseFloat(String(profile.credit_score.creator_ontime_rate || 0)).toFixed(0)}%</div>
                        <div className="text-[10px] text-muted-foreground">按时率</div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold">{profile.credit_score.total_tasks_completed}</div>
                        <div className="text-[10px] text-muted-foreground">已完成</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-4 text-xs text-muted-foreground bg-muted/20 rounded-lg">
                      暂无创作者信用记录
                    </div>
                  )}
                </div>
              )}

              {/* 无任何信用分记录 */}
              {!profile.credit_score && (
                <div className="text-center text-sm text-muted-foreground py-10 bg-muted/10 rounded-2xl border border-dashed">
                  <User className="w-10 h-10 mx-auto mb-3 opacity-10" />
                  新注册用户，暂无信用数据
                </div>
              )}
            </div>
            </div>
          </div>
        ) : (
          <div className="p-4 text-center text-sm text-muted-foreground">
            加载失败
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
