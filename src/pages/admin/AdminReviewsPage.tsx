/**
 * 内容审核系统 - 列表页
 */
import { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  getPendingReviews,
  getReviewStats,
  approveContent,
  rejectContent,
} from '@/db/admin';
import type { ContentReview, ReviewStats } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FileText,
  Image,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  TrendingUp,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

type ReviewAction = 'approve' | 'reject' | null;

export default function AdminReviewsPage() {
  const [activeTab, setActiveTab] = useState<'task' | 'work' | 'report'>('task');
  const [reviews, setReviews] = useState<ContentReview[]>([]);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedReview, setSelectedReview] = useState<ContentReview | null>(null);
  const [showActionDialog, setShowActionDialog] = useState(false);
  const [actionType, setActionType] = useState<ReviewAction>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [reviewsData, statsData] = await Promise.all([
        getPendingReviews({ contentType: activeTab, status: 'pending' }),
        getReviewStats(),
      ]);
      setReviews(reviewsData);
      setStats(statsData);
    } catch (error) {
      console.error('加载审核数据失败:', error);
      toast.error('加载审核数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async () => {
    if (!selectedReview) return;

    if (actionType === 'reject' && !rejectionReason.trim()) {
      toast.error('请选择驳回原因');
      return;
    }

    try {
      setSubmitting(true);

      if (actionType === 'approve') {
        await approveContent(selectedReview.id, reviewNotes || undefined);
        toast.success('审核通过');
      } else if (actionType === 'reject') {
        await rejectContent(selectedReview.id, rejectionReason, reviewNotes || undefined);
        toast.success('已驳回');
      }

      setShowActionDialog(false);
      setSelectedReview(null);
      setRejectionReason('');
      setReviewNotes('');
      loadData(); // 重新加载数据
    } catch (error) {
      console.error('审核操作失败:', error);
      toast.error('审核操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const openActionDialog = (review: ContentReview, action: ReviewAction) => {
    setSelectedReview(review);
    setActionType(action);
    setRejectionReason('');
    setReviewNotes('');
    setShowActionDialog(true);
  };

  const getContentTypeText = (type: string) => {
    switch (type) {
      case 'task':
        return '任务';
      case 'work':
        return '作品';
      case 'report':
        return '举报';
      default:
        return type;
    }
  };

  const getContentTypeIcon = (type: string) => {
    switch (type) {
      case 'task':
        return <FileText className="w-5 h-5" />;
      case 'work':
        return <Image className="w-5 h-5" />;
      case 'report':
        return <AlertTriangle className="w-5 h-5" />;
      default:
        return <FileText className="w-5 h-5" />;
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-4">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground">加载中...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 页面标题 */}
        <div>
          <h1 className="text-3xl font-bold">内容审核</h1>
          <p className="text-muted-foreground mt-2">审核平台内容，维护社区秩序</p>
        </div>

        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">待审核</p>
                    <p className="text-2xl font-bold">{stats.pending_count}</p>
                  </div>
                  <Clock className="w-8 h-8 text-primary" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">今日已审核</p>
                    <p className="text-2xl font-bold">{stats.today_reviewed}</p>
                  </div>
                  <Eye className="w-8 h-8 text-primary" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">今日通过</p>
                    <p className="text-2xl font-bold text-green-600">{stats.today_approved}</p>
                  </div>
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">今日驳回</p>
                    <p className="text-2xl font-bold text-red-600">{stats.today_rejected}</p>
                  </div>
                  <XCircle className="w-8 h-8 text-red-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">通过率</p>
                    <p className="text-2xl font-bold">{stats.approval_rate}%</p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-primary" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* 审核列表 */}
        <Card>
          <CardHeader>
            <CardTitle>审核队列</CardTitle>
            <CardDescription>按提交时间排序，优先处理早期提交的内容</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="task">
                  任务审核
                  {stats?.by_type?.task && (
                    <Badge variant="secondary" className="ml-2">
                      {stats.by_type.task.pending}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="work">
                  作品审核
                  {stats?.by_type?.work && (
                    <Badge variant="secondary" className="ml-2">
                      {stats.by_type.work.pending}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="report">
                  用户举报
                  {stats?.by_type?.report && (
                    <Badge variant="secondary" className="ml-2">
                      {stats.by_type.report.pending}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value={activeTab} className="mt-6">
                {reviews.length > 0 ? (
                  <div className="space-y-4">
                    {reviews.map((review) => (
                      <div
                        key={review.id}
                        className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-4 flex-1">
                            {/* 内容类型图标 */}
                            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                              {getContentTypeIcon(review.content_type)}
                            </div>

                            {/* 内容信息 */}
                            <div className="flex-1 space-y-2">
                              {/* 标题和类型 */}
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-medium">
                                  {String(review.content_snapshot?.title || '无标题')}
                                </h3>
                                <Badge variant="outline">
                                  {getContentTypeText(review.content_type)}
                                </Badge>
                                {review.flagged_keywords && review.flagged_keywords.length > 0 && (
                                  <Badge variant="destructive">
                                    <AlertTriangle className="w-3 h-3 mr-1" />
                                    敏感词
                                  </Badge>
                                )}
                              </div>

                              {/* 提交者信息 */}
                              <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                                <span>提交者: {review.submitter_name || '未知用户'}</span>
                                <span>
                                  提交于{' '}
                                  {String(formatDistanceToNow(new Date(review.created_at), {
                                    addSuffix: true,
                                    locale: zhCN,
                                  }))}
                                </span>
                              </div>

                              {/* 内容预览 */}
                              {review.content_snapshot?.description && (
                                <p className="text-sm text-muted-foreground line-clamp-2">
                                  {String(review.content_snapshot.description)}
                                </p>
                              )}

                              {/* 敏感词标记 */}
                              {review.flagged_keywords && review.flagged_keywords.length > 0 && (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm text-destructive">检测到敏感词:</span>
                                  {review.flagged_keywords.map((keyword, index) => (
                                    <Badge key={index} variant="destructive" className="text-xs">
                                      {keyword}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 操作按钮 */}
                          <div className="flex gap-2 flex-shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-green-600 border-green-600 hover:bg-green-50"
                              onClick={() => openActionDialog(review, 'approve')}
                            >
                              <CheckCircle className="w-4 h-4 mr-1" />
                              通过
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 border-red-600 hover:bg-red-50"
                              onClick={() => openActionDialog(review, 'reject')}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              驳回
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <CheckCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">暂无待审核内容</p>
                    <p className="text-sm text-muted-foreground mt-2">
                      当前队列中没有需要审核的{getContentTypeText(activeTab)}
                    </p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* 审核操作对话框 */}
      <Dialog open={showActionDialog} onOpenChange={setShowActionDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {actionType === 'approve' && '通过审核'}
              {actionType === 'reject' && '驳回审核'}
            </DialogTitle>
            <DialogDescription>
              {actionType === 'approve' && '确认该内容符合平台规范，通过审核'}
              {actionType === 'reject' && '该内容不符合平台规范，需要驳回'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* 内容预览 */}
            {selectedReview && (
              <div className="p-4 bg-muted rounded-lg space-y-2">
                <div className="font-medium">
                  {String(selectedReview.content_snapshot?.title || '无标题')}
                </div>
                {selectedReview.content_snapshot?.description && (
                  <p className="text-sm text-muted-foreground">
                    {String(selectedReview.content_snapshot.description as string)}
                  </p>
                )}
                {selectedReview.flagged_keywords && selectedReview.flagged_keywords.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-destructive">敏感词:</span>
                    {selectedReview.flagged_keywords.map((keyword, index) => (
                      <Badge key={index} variant="destructive" className="text-xs">
                        {keyword}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 驳回原因选择 */}
            {actionType === 'reject' && (
              <div>
                <Label>驳回原因 *</Label>
                <Select value={rejectionReason} onValueChange={setRejectionReason}>
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="请选择驳回原因" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inappropriate_content">内容不当</SelectItem>
                    <SelectItem value="spam">垃圾信息</SelectItem>
                    <SelectItem value="copyright_violation">侵犯版权</SelectItem>
                    <SelectItem value="false_information">虚假信息</SelectItem>
                    <SelectItem value="low_quality">质量过低</SelectItem>
                    <SelectItem value="violation_of_rules">违反平台规则</SelectItem>
                    <SelectItem value="other">其他原因</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* 审核备注 */}
            <div>
              <Label>审核备注（可选）</Label>
              <Textarea
                placeholder="添加审核备注..."
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={3}
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowActionDialog(false)}>
              取消
            </Button>
            <Button
              onClick={handleReview}
              disabled={submitting}
              variant={actionType === 'approve' ? 'default' : 'destructive'}
            >
              {submitting ? '提交中...' : '确认'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
