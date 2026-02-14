import { useState, useEffect } from 'react';
import { TaskApplication, CreditScore } from '@/types/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  User, 
  Star, 
  CheckCircle2, 
  ThumbsUp, 
  Clock, 
  Briefcase,
  TrendingUp,
  ExternalLink,
  MessageSquare
} from 'lucide-react';
import BadgeDisplay from '@/components/badge/BadgeDisplay';
import { formatUserDisplayName } from '@/utils/format';
import { getCreditScore } from '@/db/api';
import ReviewList from '@/components/review/ReviewList';

interface ApplicantDetailDialogProps {
  application: TaskApplication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept?: () => void;
  onReject?: () => void;
  showActions?: boolean;
}

export function ApplicantDetailDialog({
  application,
  open,
  onOpenChange,
  onAccept,
  onReject,
  showActions = true,
}: ApplicantDetailDialogProps) {
  const [creditScore, setCreditScore] = useState<CreditScore | null>(null);
  const [loadingCredit, setLoadingCredit] = useState(false);
  const [showAcceptConfirm, setShowAcceptConfirm] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);

  // 加载信用分数据
  useEffect(() => {
    if (open && application?.creator?.id) {
      loadCreditScore();
    } else {
      // 重置状态
      setCreditScore(null);
      setLoadingCredit(false);
      setShowAcceptConfirm(false);
      setShowRejectConfirm(false);
    }
  }, [open, application]);

  const loadCreditScore = async () => {
    if (!application?.creator?.id) return;
    
    setLoadingCredit(true);
    try {
      const data = await getCreditScore(application.creator.id);
      setCreditScore(data);
    } catch (error) {
      console.error('加载信用分失败:', error);
    } finally {
      setLoadingCredit(false);
    }
  };

  if (!application || !application.creator) return null;

  const creator = application.creator;
  const portfolios = application.portfolios || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[95vh] overflow-hidden flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>申请者详情</DialogTitle>
          <DialogDescription>
            查看申请者的完整信息和作品
          </DialogDescription>
        </DialogHeader>

        {/* 基本信息卡片 - 固定在顶部 */}
        <div className="flex items-start gap-4 p-4 bg-muted/50 rounded-lg shrink-0">
          <Avatar className="w-16 h-16">
            <AvatarImage src={creator.avatar_url} />
            <AvatarFallback>
              <User className="w-8 h-8" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {formatUserDisplayName(creator.nickname, creator.phone)}
              </h3>
              <Badge 
                variant="default"
                className={
                  application.status === 'pending' 
                    ? 'bg-blue-500 hover:bg-blue-600 text-white'
                    : application.status === 'accepted'
                    ? 'bg-green-500 hover:bg-green-600 text-white'
                    : 'bg-red-500 hover:bg-red-600 text-white'
                }
              >
                {application.status === 'pending' ? '待处理' : 
                 application.status === 'accepted' ? '已接受' : '已拒绝'}
              </Badge>
            </div>
            
            {/* 创作者信用分（申请者以创作者身份申请任务） */}
            {loadingCredit ? (
              <Skeleton className="h-8 w-32 bg-muted" />
            ) : creditScore ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 text-lg">
                  <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                  <span className="font-semibold text-primary">{creditScore.creator_score}</span>
                  <span className="text-sm text-muted-foreground">分</span>
                </div>
                <span className="text-xs text-muted-foreground">创作者信用分</span>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">暂无信用记录</div>
            )}
          </div>
        </div>

        {/* 标签页 */}
        <Tabs defaultValue="info" className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="grid w-full grid-cols-2 shrink-0">
            <TabsTrigger value="info">基本信息</TabsTrigger>
            <TabsTrigger value="reviews">
              <MessageSquare className="w-4 h-4 mr-2" />
              评价记录
            </TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="flex-1 overflow-y-auto pr-2 -mr-2 space-y-6 mt-4">
            {/* 完整信用数据 */}
            <div>
              <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                信用数据
              </h4>
              {loadingCredit ? (
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-24 bg-muted" />
                  <Skeleton className="h-24 bg-muted" />
                </div>
              ) : creditScore ? (
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 border rounded-lg text-center">
                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                      <CheckCircle2 className="w-4 h-4" />
                      <span className="text-xs">完成率</span>
                    </div>
                    <div className="text-2xl font-bold text-primary">
                      {parseFloat(String(creditScore.creator_completion_rate || 0)).toFixed(0)}%
                    </div>
                  </div>
                  <div className="p-3 border rounded-lg text-center">
                    <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                      <Clock className="w-4 h-4" />
                      <span className="text-xs">按时率</span>
                    </div>
                    <div className="text-2xl font-bold text-primary">
                      {parseFloat(String(creditScore.creator_ontime_rate || 0)).toFixed(0)}%
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground text-center py-4">
                  暂无信用数据
                </div>
              )}
            </div>

            {/* 历史数据 */}
            <div>
              <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <Briefcase className="w-4 h-4" />
                历史数据
              </h4>
              {loadingCredit ? (
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-20 bg-muted" />
                  <Skeleton className="h-20 bg-muted" />
                </div>
              ) : creditScore ? (
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-3 border rounded-lg">
                    <div className="text-sm text-muted-foreground mb-1">总接单量</div>
                    <div className="text-xl font-semibold">
                      {creditScore.total_tasks_taken} 单
                    </div>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <div className="text-sm text-muted-foreground mb-1">成功完成</div>
                    <div className="text-xl font-semibold text-primary flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {creditScore.total_tasks_completed} 单
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground text-center py-4">
                  暂无历史数据
                </div>
              )}
            </div>

            {/* 专区徽章 */}
            <div>
              <h4 className="text-sm font-semibold mb-3">专区徽章</h4>
              <BadgeDisplay userId={creator.id} compact />
            </div>

            {/* 自我介绍 */}
            {application.introduction && (
              <div>
                <h4 className="text-sm font-semibold mb-2">自我介绍</h4>
                <p className="text-sm text-muted-foreground p-3 bg-muted/50 rounded-lg">
                  {application.introduction}
                </p>
              </div>
            )}

            {/* 任务相关作品 */}
            {portfolios.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-3">
                  任务相关作品 ({portfolios.length})
                </h4>
                <div className="grid grid-cols-1 @md:grid-cols-2 gap-4">
                  {portfolios.map((portfolio) => (
                    <div key={portfolio.id} className="border rounded-lg overflow-hidden">
                      {/* 视频播放器 */}
                      {portfolio.video_url && (
                        <div className="aspect-video bg-black relative">
                          <video
                            src={portfolio.video_url}
                            poster={portfolio.thumbnail_url}
                            controls
                            preload="metadata"
                            className="w-full h-full object-contain"
                          >
                            您的浏览器不支持视频播放
                          </video>
                        </div>
                      )}
                      {/* 作品信息 */}
                      <div className="p-3 space-y-1">
                        <h5 className="font-medium text-sm line-clamp-1">
                          {portfolio.title}
                        </h5>
                        {portfolio.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {portfolio.description}
                          </p>
                        )}
                        {portfolio.external_link && (
                          <a
                            href={portfolio.external_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            查看原作品
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 作品链接 */}
            {application.portfolio_links && application.portfolio_links.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-2">作品链接</h4>
                <div className="space-y-2">
                  {application.portfolio_links.map((link, index) => (
                    <a
                      key={index}
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-primary hover:underline p-2 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span className="truncate">{link}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* 操作按钮 */}
            {showActions && application.status === 'pending' && (
              <div className="flex gap-3 pt-4 border-t">
                <Button 
                  className="flex-1"
                  onClick={() => setShowAcceptConfirm(true)}
                >
                  接受申请
                </Button>
                <Button 
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowRejectConfirm(true)}
                >
                  拒绝申请
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="reviews" className="flex-1 overflow-y-auto pr-2 -mr-2 mt-4">
            <ReviewList userId={creator.id} />
          </TabsContent>
        </Tabs>
      </DialogContent>

      {/* 接受申请确认对话框 */}
      <AlertDialog open={showAcceptConfirm} onOpenChange={setShowAcceptConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认接受申请</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要接受 <span className="font-semibold text-foreground">{formatUserDisplayName(creator.nickname, creator.phone)}</span> 的申请吗？
              <br />
              <br />
              接受后，任务将进入进行中状态，其他申请者将被自动拒绝。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onAccept?.();
                onOpenChange(false);
                setShowAcceptConfirm(false);
              }}
            >
              确认接受
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 拒绝申请确认对话框 */}
      <AlertDialog open={showRejectConfirm} onOpenChange={setShowRejectConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认拒绝申请</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要拒绝 <span className="font-semibold text-foreground">{formatUserDisplayName(creator.nickname, creator.phone)}</span> 的申请吗？
              <br />
              <br />
              拒绝后，该创作者将无法再次申请此任务。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onReject?.();
                onOpenChange(false);
                setShowRejectConfirm(false);
              }}
            >
              确认拒绝
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
