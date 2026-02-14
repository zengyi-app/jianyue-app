import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getUserReviews, getUserReviewsByZone } from '@/db/api';
import { formatUserDisplayName } from '@/utils/format';
import { formatRelativeTime } from '@/utils/format';
import type { ReviewWithTask, ZoneType } from '@/types/types';
import { Star, Clock, MessageSquare, Briefcase } from 'lucide-react';
import { toast } from 'sonner';

interface ReviewListProps {
  userId: string;
}

// 专区名称映射
const ZONE_NAMES: Record<ZoneType, string> = {
  douyin: '短视频专区',
  ecommerce: '电商专区',
  enterprise: '企业专区',
  budget_100: '百元专区',
  free: '免费专区',
};

// 专区颜色映射
const ZONE_COLORS: Record<ZoneType, string> = {
  douyin: 'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200',
  ecommerce: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  enterprise: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  budget_100: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  free: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200',
};

export default function ReviewList({ userId }: ReviewListProps) {
  const [reviews, setReviews] = useState<ReviewWithTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeZone, setActiveZone] = useState<'all' | ZoneType>('all');

  const loadReviews = async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      let data: ReviewWithTask[];
      
      if (activeZone === 'all') {
        data = await getUserReviews(userId);
      } else {
        data = await getUserReviewsByZone(userId, activeZone);
      }
      
      setReviews(data);
    } catch (error) {
      console.error('加载评价记录失败:', error);
      toast.error('加载评价记录失败');
    } finally {
      setLoading(false);
    }
  };

  // 加载评价记录
  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, activeZone]);

  // 渲染星级
  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= rating
                ? 'fill-yellow-400 text-yellow-400'
                : 'text-gray-300 dark:text-gray-600'
            }`}
          />
        ))}
      </div>
    );
  };

  // 计算统计数据
  const stats = {
    total: reviews.length,
    avgRating: reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0',
    goodRate: reviews.length > 0
      ? ((reviews.filter(r => r.rating >= 4).length / reviews.length) * 100).toFixed(0)
      : '0',
  };

  return (
    <div className="space-y-4">
      {/* 统计概览 */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-primary">{stats.total}</div>
            <div className="text-sm text-muted-foreground">总评价数</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-primary">{stats.avgRating}</div>
            <div className="text-sm text-muted-foreground">平均评分</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-primary">{stats.goodRate}%</div>
            <div className="text-sm text-muted-foreground">好评率</div>
          </CardContent>
        </Card>
      </div>

      {/* 专区筛选 */}
      <Tabs value={activeZone} onValueChange={(v) => setActiveZone(v as 'all' | ZoneType)}>
        <TabsList className="w-full grid grid-cols-3 md:grid-cols-6">
          <TabsTrigger value="all">全部</TabsTrigger>
          <TabsTrigger value="douyin">短视</TabsTrigger>
          <TabsTrigger value="ecommerce">电商</TabsTrigger>
          <TabsTrigger value="enterprise">企业</TabsTrigger>
          <TabsTrigger value="budget_100">百元</TabsTrigger>
          <TabsTrigger value="free">免费</TabsTrigger>
        </TabsList>

        <TabsContent value={activeZone} className="space-y-4 mt-4">
          {loading ? (
            // 加载骨架屏
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Card key={i}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-10 h-10 rounded-full bg-muted" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-32 bg-muted" />
                        <Skeleton className="h-3 w-24 bg-muted" />
                      </div>
                    </div>
                    <Skeleton className="h-16 w-full bg-muted" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : reviews.length === 0 ? (
            // 空状态
            <Card>
              <CardContent className="p-12 text-center">
                <MessageSquare className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                <div className="text-muted-foreground">
                  {activeZone === 'all' ? '暂无评价记录' : `暂无${ZONE_NAMES[activeZone as ZoneType]}的评价记录`}
                </div>
              </CardContent>
            </Card>
          ) : (
            // 评价列表
            <div className="space-y-4">
              {reviews.map((review) => (
                <Card key={review.id}>
                  <CardContent className="p-4 space-y-3">
                    {/* 评价者信息和星级 */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-sm">
                            {review.rater
                              ? formatUserDisplayName(review.rater.nickname, review.rater.phone)
                              : '匿名用户'}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {review.rater_role === 'creator' ? '创作者' : '发布者'}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          {renderStars(review.rating)}
                          <span className="text-sm text-muted-foreground">
                            {review.rating}.0分
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground shrink-0">
                        {formatRelativeTime(review.created_at)}
                      </div>
                    </div>

                    {/* 评价内容 */}
                    {review.comment && (
                      <div className="text-sm text-foreground bg-muted/50 rounded-lg p-3">
                        {review.comment}
                      </div>
                    )}

                    {/* 任务信息 */}
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <Briefcase className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground truncate flex-1">
                        来自任务：{review.task?.title || '未知任务'}
                      </span>
                      {review.task?.zone_type && (
                        <Badge
                          variant="secondary"
                          className={`text-xs ${ZONE_COLORS[review.task.zone_type as ZoneType]}`}
                        >
                          {ZONE_NAMES[review.task.zone_type as ZoneType]}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
