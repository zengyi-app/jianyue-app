import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getProfile, updateUserStats, getUserQuotaDetails } from '@/db/api';
import type { Profile, UserQuotaDetails } from '@/types/types';
import { User, Clock, LogOut, FileText, Briefcase, Star, HelpCircle } from 'lucide-react';
import { toast } from 'sonner';
import CreatorCreditCard from '@/components/credit/CreatorCreditCard';
import PublisherCreditCard from '@/components/credit/PublisherCreditCard';
import BadgeDisplay from '@/components/badge/BadgeDisplay';
import ReviewList from '@/components/review/ReviewList';

export default function ProfilePage() {
  const { user, profile, signOut } = useAuth();
  const [profileData, setProfileData] = useState<Profile | null>(profile);
  const [quotaDetails, setQuotaDetails] = useState<UserQuotaDetails | null>(null);
  const [loading, setLoading] = useState(false);

  // 每次进入页面时加载最新数据
  useEffect(() => {
    if (user) {
      loadProfile();
    }
  }, [user]);

  const loadProfile = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      // 先获取 profile 数据（关键数据）
      const data = await getProfile(user.id);
      setProfileData(data);
      
      // 获取额度点详情
      try {
        const quota = await getUserQuotaDetails(user.id);
        setQuotaDetails(quota);
      } catch (quotaError) {
        console.error('获取额度点失败:', quotaError);
        // 不影响页面显示
      }
      
      // 后台更新统计数据（非关键，失败不影响页面显示）
      try {
        await updateUserStats(user.id);
        // 更新成功后重新获取数据
        const updatedData = await getProfile(user.id);
        setProfileData(updatedData);
      } catch (statsError) {
        console.error('更新统计数据失败:', statsError);
        // 不抛出错误，允许页面继续显示
      }
    } catch (error) {
      console.error('加载个人信息失败:', error);
      toast.error('加载个人信息失败');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      toast.success('已退出登录');
    } catch (error) {
      console.error('退出登录失败:', error);
      toast.error('退出登录失败');
    }
  };

  if (loading || !profileData) {
    return (
      <MainLayout>
        <div className="p-4 flex items-center justify-center min-h-[50vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 用户信息卡片 */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <Avatar className="w-16 h-16">
                <AvatarImage src={profileData.avatar_url} />
                <AvatarFallback>
                  <User className="w-8 h-8" />
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <h2 className="text-xl font-bold">
                  {profileData.nickname || '未设置昵称'}
                </h2>
                <p className="text-sm text-muted-foreground">{profileData.phone}</p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/profile/edit">编辑</Link>
              </Button>
            </div>
            {profileData.bio && (
              <p className="mt-4 text-sm text-muted-foreground">{profileData.bio}</p>
            )}
          </CardContent>
        </Card>

        {/* 双信用评分卡片 */}
        {user && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CreatorCreditCard userId={user.id} />
            <PublisherCreditCard userId={user.id} />
          </div>
        )}

        {/* 专区徽章展示 */}
        {user && <BadgeDisplay userId={user.id} />}

        {/* 标签页：个人信息和评价记录 */}
        <Tabs defaultValue="info" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="info">个人信息</TabsTrigger>
            <TabsTrigger value="reviews">
              <Star className="w-4 h-4 mr-2" />
              评价记录
            </TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="space-y-4 mt-4">
            {/* 额度信息 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-primary" />
                  当前额度点
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="icon" className="w-6 h-6 rounded-full hover:bg-muted p-0">
                        <HelpCircle className="w-4 h-4 text-muted-foreground" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-72 p-4" align="start">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 border-b pb-2 border-border/50">
                          <span className="text-lg">🎓</span>
                          <h4 className="font-bold">额度点小课堂</h4>
                        </div>
                        <div className="space-y-3 text-sm">
                          <p className="font-bold text-primary bg-primary/5 p-2 rounded-lg">这是您的 “接单信用额度” ！</p>
                          <div className="space-y-2">
                            <div className="flex gap-2">
                              <span className="font-black text-orange-500 shrink-0">怎么来？</span>
                              <span className="text-muted-foreground">信用好，额度高。</span>
                            </div>
                            <div className="flex gap-2">
                              <span className="font-black text-blue-500 shrink-0">怎么用？</span>
                              <span className="text-muted-foreground">接多个任务会按价格消耗额度点。</span>
                            </div>
                            <div className="flex gap-2">
                              <span className="font-black text-green-600 shrink-0">怎么恢复？</span>
                              <span className="text-muted-foreground">任务结束，额度点自动返还。</span>
                            </div>
                          </div>
                          <p className="pt-2 text-[11px] text-muted-foreground border-t border-border/50 font-medium text-center">
                            维护信用，积累额度，接单更自由！
                          </p>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </CardTitle>
                <CardDescription>
                  基于您的创作者信用分动态分配，任务消耗不同额度点
                </CardDescription>
              </CardHeader>
              <CardContent>
                {quotaDetails ? (
                  <div className="space-y-6">
                    {/* 进度展示 */}
                    <div className="space-y-3">
                      <div className="flex justify-between items-end">
                        <div className="space-y-1">
                          <span className="text-sm text-muted-foreground font-medium">可用余额</span>
                          <div className="flex items-baseline gap-1">
                            <span className="text-4xl font-black tracking-tighter text-primary">
                              {quotaDetails.available_points}
                            </span>
                            <span className="text-sm text-muted-foreground font-medium">/ {quotaDetails.total_points} 点</span>
                          </div>
                        </div>
                        <Badge 
                          variant="secondary" 
                          className={cn(
                            "px-2 py-1 h-fit transition-colors",
                            quotaDetails.used_points >= quotaDetails.total_points ? "bg-red-100 text-red-700 hover:bg-red-100" : ""
                          )}
                        >
                          已使用 {quotaDetails.used_points}
                        </Badge>
                      </div>
                      <Progress 
                        value={(quotaDetails.used_points / quotaDetails.total_points) * 100} 
                        className="h-2.5 bg-muted"
                      />
                    </div>

                    {/* 详情网格 */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-muted/30 p-3 rounded-2xl flex flex-col items-center justify-center space-y-1 border border-border/50">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">总配额</p>
                        <p className="text-lg font-bold tabular-nums">{quotaDetails.total_points}</p>
                      </div>
                      <div className="bg-muted/30 p-3 rounded-2xl flex flex-col items-center justify-center space-y-1 border border-border/50">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">占用中</p>
                        <p className="text-lg font-bold tabular-nums text-orange-500">{quotaDetails.used_points}</p>
                      </div>
                      <div className="bg-muted/30 p-3 rounded-2xl flex flex-col items-center justify-center space-y-1 border border-border/50">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">剩余</p>
                        <p className="text-lg font-bold tabular-nums text-green-600">{quotaDetails.available_points}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">加载中...</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 快捷入口 */}
            <Card>
              <CardContent className="pt-6 space-y-2">
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link to="/wallet">
                    <Clock className="w-4 h-4 mr-2" />
                    我的钱包
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link to="/my-tasks">
                    <Briefcase className="w-4 h-4 mr-2" />
                    我的任务
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link to="/portfolio">
                    <FileText className="w-4 h-4 mr-2" />
                    作品集管理
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* 退出登录 */}
            <Button variant="destructive" className="w-full" onClick={handleLogout}>
              <LogOut className="w-4 h-4 mr-2" />
              退出登录
            </Button>
          </TabsContent>

          <TabsContent value="reviews" className="mt-4">
            {user && <ReviewList userId={user.id} />}
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
