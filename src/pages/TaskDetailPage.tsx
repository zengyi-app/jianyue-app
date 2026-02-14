import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import RatingDialog from '@/components/credit/RatingDialog';
import AutoRatingNotice from '@/components/rating/AutoRatingNotice';
import { TaskStatusTimeline } from '@/components/TaskStatusTimeline';
import { TaskStatusBadge } from '@/components/TaskStatusBadge';
import { formatDurationSeconds } from '@/utils/duration';
import { ApplicantDetailDialog } from '@/components/task/ApplicantDetailDialog';
import { CancellationDialog } from '@/components/task/CancellationDialog';
import DisputeButton from '@/components/task/DisputeButton';
import TaskQASection from '@/components/task/TaskQASection';
import UserCreditPopover from '@/components/user/UserCreditPopover';
import { getZoneConfig } from '@/config/zones';
import { getTask, getTaskApplications, updateApplication, updateTask, createNotification, confirmTask, releaseApplicationQuota, hasUserRatedTask, updateUserStats, selectCreator, getTaskStatusHistory, getTaskCancellationRequest, createCancellationRequest, respondToCancellationRequest } from '@/db/api';
import { notifyMatchSuccess, notifySelected, notifyApplicationsRejected } from '@/utils/notifications';
import { formatCompletionTime } from '@/utils/timeFormat';
import { formatUserDisplayName } from '@/utils/format';
import { formatDeadline, isDeadlineSoon, isDeadlinePassed } from '@/utils/time';
import type { Task, TaskApplication, TaskStatusHistory, TaskCancellationRequest } from '@/types/types';
import { ArrowLeft, Clock, DollarSign, User, Star, MessageCircle, CheckCircle, Eye, XCircle, Video, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [applications, setApplications] = useState<TaskApplication[]>([]);
  const [statusHistory, setStatusHistory] = useState<TaskStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [showStatusTimeline, setShowStatusTimeline] = useState(false);
  const [cancellationDialogOpen, setCancellationDialogOpen] = useState(false);
  const [cancellationRequest, setCancellationRequest] = useState<TaskCancellationRequest | null>(null);
  const [selectedApplicant, setSelectedApplicant] = useState<TaskApplication | null>(null);
  const [applicantDetailOpen, setApplicantDetailOpen] = useState(false);
  const [showRatingBanner, setShowRatingBanner] = useState(false);

  useEffect(() => {
    if (id) {
      loadTaskDetail();
    }
  }, [id]);

  const loadTaskDetail = async () => {
    if (!id || !user) return;
    
    setLoading(true);
    try {
      const taskData = await getTask(id);
      setTask(taskData);

      // 如果是发布者，加载申请列表
      if (taskData && taskData.publisher_id === user.id) {
        const applicationsData = await getTaskApplications(id);
        setApplications(applicationsData);
      }

      // 加载状态历史
      const historyData = await getTaskStatusHistory(id);
      setStatusHistory(historyData);

      // 加载取消申请（如果任务进行中）
      if (taskData && taskData.status === 'in_progress') {
        const cancellationData = await getTaskCancellationRequest(id);
        setCancellationRequest(cancellationData);
      }

      // 检查是否已评价（使用新信用系统）
      if (taskData && taskData.status === 'completed') {
        const reviewed = await hasUserRatedTask(id, user.id);
        setHasReviewed(reviewed);
        
        // 如果任务已完成但用户未评价，显示评价提示横幅
        if (!reviewed) {
          setShowRatingBanner(true);
        }
      }
    } catch (error) {
      console.error('加载任务详情失败:', error);
      toast.error('加载任务详情失败');
    } finally {
      setLoading(false);
    }
  };

  // 选择创作者（自动拒绝其他申请者）
  const handleAcceptApplication = async (application: TaskApplication) => {
    if (!id || !task || !user) return;

    try {
      // 使用新的 selectCreator 函数，自动拒绝其他申请者并释放额度
      const result = await selectCreator(id, application.creator_id);

      // 发送通知（失败不影响主流程）
      try {
        const creatorName = formatUserDisplayName(application.creator?.nickname, application.creator?.phone) || '创作者';
        const publisherName = formatUserDisplayName(task.publisher?.nickname, task.publisher?.phone) || '发布者';

        // 发送匹配成功通知给发布者
        await notifyMatchSuccess(
          task.publisher_id,
          id,
          task.title,
          creatorName
        );

        // 发送被选中通知给创作者
        await notifySelected(
          application.creator_id,
          id,
          task.title,
          publisherName
        );

        // 批量发送申请被拒通知给其他创作者
        if (result.rejected_creator_ids && result.rejected_creator_ids.length > 0) {
          await notifyApplicationsRejected(
            result.rejected_creator_ids,
            id,
            task.title
          );
        }
      } catch (notificationError) {
        console.error('发送通知失败:', notificationError);
      }

      toast.success(
        `已选择创作者${result.rejected_count > 0 ? `，其他 ${result.rejected_count} 位申请者已自动拒绝` : ''}`
      );
      loadTaskDetail(); // 重新加载数据
    } catch (error: any) {
      console.error('选择创作者失败:', error);
      toast.error(error.message || '选择创作者失败');
    }
  };

  // 拒绝申请
  const handleRejectApplication = async (application: TaskApplication) => {
    if (!id || !task) return;

    try {
      // 更新申请状态为已拒绝
      await updateApplication(application.id, { status: 'rejected' });

      // 释放额度（任务申请数-1，创作者当前任务数-1）
      await releaseApplicationQuota(id, application.creator_id);

      // 尝试发送通知给创作者（失败不影响主流程）
      try {
        await createNotification({
          user_id: application.creator_id,
          type: 'rejected',
          related_type: 'task',
          title: '申请未通过',
          content: `很抱歉，您的任务申请「${task.title}」未被接受。`,
          related_id: id,
        });
      } catch (notificationError) {
        console.error('发送通知失败:', notificationError);
      }

      toast.success('已拒绝申请，额度已释放');
      loadTaskDetail(); // 重新加载数据
    } catch (error) {
      console.error('拒绝申请失败:', error);
      toast.error('拒绝申请失败');
    }
  };

  // 确认任务完成
  const handleConfirmTask = async () => {
    if (!user || !id || !task) return;

    const isPublisher = task.publisher_id === user.id;
    const role = isPublisher ? 'publisher' : 'creator';
    const roleText = isPublisher ? '发布者' : '创作者';

    try {
      const updatedTask = await confirmTask(id, role);

      // 发送通知给对方
      const receiverId = isPublisher ? task.selected_creator_id : task.publisher_id;
      if (receiverId) {
        try {
          await createNotification({
            user_id: receiverId,
            type: 'task_confirmed',
            related_type: 'task',
            title: `${roleText}已确认任务`,
            content: `任务「${task.title}」的${roleText}已确认${isPublisher ? '收到作品' : '完成任务'}`,
            related_id: id,
          });
        } catch (notificationError) {
          console.error('发送通知失败:', notificationError);
        }
      }

      // 检查是否双方都确认了
      if (updatedTask && updatedTask.status === 'completed') {
        toast.success('任务已完成！');
        // 任务完成后，显示评价对话框
        setReviewDialogOpen(true);
        // 同时显示评价提示横幅（如果用户关闭对话框，横幅会提醒他们）
        setShowRatingBanner(true);
      } else {
        toast.success(`已确认${isPublisher ? '收到作品' : '完成任务'}，等待对方确认`);
      }

      loadTaskDetail(); // 重新加载数据
    } catch (error) {
      console.error('确认任务失败:', error);
      const errorMessage = error instanceof Error ? error.message : '确认任务失败';
      toast.error(errorMessage);
    }
  };

  // 评价成功回调
  const handleRatingSuccess = () => {
    setHasReviewed(true);
    setShowRatingBanner(false); // 隐藏评价提示横幅
    setReviewDialogOpen(false);
    loadTaskDetail(); // 重新加载任务详情
  };

  // 取消任务
  const handleCancelTask = async () => {
    if (!id || !task) return;

    try {
      await updateTask(id, { status: 'cancelled' });
      toast.success('任务已取消');
      loadTaskDetail();
    } catch (error) {
      console.error('取消任务失败:', error);
      toast.error('取消任务失败');
    }
  };

  // 处理创建取消申请
  const handleCreateCancellationRequest = async (reason: string) => {
    if (!id || !task || !user) return;

    const responderId = task.publisher_id === user.id 
      ? task.selected_creator_id 
      : task.publisher_id;

    if (!responderId) {
      toast.error('无法发起取消申请');
      return;
    }

    try {
      await createCancellationRequest({
        taskId: id,
        requesterId: user.id,
        responderId,
        reason,
      });

      // 发送通知给对方
      const responderName = task.publisher_id === user.id
        ? formatUserDisplayName(task.selected_creator?.nickname, task.selected_creator?.phone) || '创作者'
        : formatUserDisplayName(task.publisher?.nickname, task.publisher?.phone) || '发布者';
      
      await createNotification({
        user_id: responderId,
        type: 'task_update',
        title: '收到任务取消申请',
        content: `对方申请取消任务「${task.title}」，请及时处理`,
        related_id: id,
        related_type: 'task',
      });

      // 重新加载数据
      await loadTaskDetail();
    } catch (error) {
      console.error('创建取消申请失败:', error);
      throw error;
    }
  };

  // 处理响应取消申请
  const handleRespondToCancellationRequest = async (approved: boolean, note?: string) => {
    if (!cancellationRequest || !task || !user) return;

    try {
      await respondToCancellationRequest({
        requestId: cancellationRequest.id,
        approved,
        responderNote: note,
      });

      // 发送通知给申请人
      const notificationTitle = approved ? '对方同意取消任务' : '对方拒绝取消申请';
      const notificationContent = approved 
        ? `任务「${task.title}」已取消`
        : `对方拒绝了您的取消申请${note ? `：${note}` : ''}`;

      await createNotification({
        user_id: cancellationRequest.requester_id,
        type: 'task_update',
        title: notificationTitle,
        content: notificationContent,
        related_id: task.id,
        related_type: 'task',
      });

      // 重新加载数据
      await loadTaskDetail();
    } catch (error) {
      console.error('响应取消申请失败:', error);
      throw error;
    }
  };

  const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      published: '可申请',
      in_progress: '进行中',
      submitted: '已提交作品',
      completed: '已完成',
      cancelled: '已取消',
      disputed: '仲裁中',
      arbitration_completed: '平台已裁决完成',
    };
    return statusMap[status] || status;
  };

  const isPublisher = task && user && task.publisher_id === user.id;
  const canApply = task && task.status === 'published' && task.applications_count < task.max_applications && !isPublisher;
  // 显示编辑和取消按钮的条件：发布者 + 状态为published
  const showEditAndCancel = isPublisher && task && task.status === 'published';
  // 可以编辑或取消任务的条件：申请者为0
  const canEditOrCancel = task && task.applications_count === 0;
  // 有申请者时的提示信息
  const hasApplicants = task && task.applications_count > 0;

  // 计算任务完成后是否在1个月内
  const isCompletedWithinOneMonth = () => {
    if (!task || task.status !== 'completed') return false;
    const completedTime = new Date(task.updated_at);
    const oneMonthLater = new Date(completedTime);
    oneMonthLater.setMonth(oneMonthLater.getMonth() + 1);
    return new Date() < oneMonthLater;
  };

  // 是否显示聊天按钮
  const showChatButton = task && task.selected_creator_id && user && 
    (task.publisher_id === user.id || task.selected_creator_id === user.id) && (
      task.status === 'in_progress' || 
      task.status === 'submitted' || 
      task.status === 'disputed' || // 仲裁中也可以聊天
      (task.status === 'completed' && isCompletedWithinOneMonth())
    );

  if (loading) {
    return (
      <MainLayout>
        <div className="p-4 space-y-4">
          <Skeleton className="h-10 w-full bg-gray-200 dark:bg-gray-800" />
          <Skeleton className="h-64 w-full bg-gray-200 dark:bg-gray-800" />
        </div>
      </MainLayout>
    );
  }

  if (!task) {
    return (
      <MainLayout>
        <div className="p-4">
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              任务不存在
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-xl font-bold">任务详情</h1>
        </div>

        {/* 评价提示横幅 */}
        {showRatingBanner && !hasReviewed && task.status === 'completed' && (
          <div className="p-4 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium text-orange-900 dark:text-orange-100">
                  ⭐ 任务已完成，请为对方评价
                </p>
                <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                  您的评价将帮助其他用户做出更好的选择，也会影响对方的信用分
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setReviewDialogOpen(true)}
                className="ml-3 bg-orange-500 hover:bg-orange-600 text-white"
              >
                立即评价
              </Button>
            </div>
          </div>
        )}

        {/* 任务信息 */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <CardTitle className="text-xl">{task.title}</CardTitle>
                {/* 任务编号 */}
                {task.task_number && (
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs text-muted-foreground">任务编号：</span>
                    <code className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded font-mono">
                      {task.task_number}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => {
                        navigator.clipboard.writeText(task.task_number || '');
                        toast.success('任务编号已复制');
                      }}
                    >
                      复制
                    </Button>
                  </div>
                )}
              </div>
              <Badge>{getStatusText(task.status)}</Badge>
            </div>
            {/* 任务类型标签 */}
            {task.tags && task.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {task.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-sm">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <h3 className="font-semibold">任务描述</h3>
              <p className="text-muted-foreground whitespace-pre-wrap">{task.description}</p>
            </div>

            {/* 专区特有字段展示 */}
            {(() => {
              // 调试日志
              console.log('任务专区类型:', task.zone_type);
              console.log('任务额外字段:', task.extra_fields);
              console.log('额外字段是否存在:', task.extra_fields && Object.keys(task.extra_fields).length > 0);
              
              if (!task.zone_type || !task.extra_fields || Object.keys(task.extra_fields).length === 0) {
                return null;
              }

              const zoneConfig = getZoneConfig(task.zone_type);
              console.log('专区配置:', zoneConfig);
              console.log('专区额外字段配置:', zoneConfig.extraFields);

              if (!zoneConfig.extraFields || zoneConfig.extraFields.length === 0) {
                return null;
              }

              return (
                <div className="space-y-2 pt-2 border-t">
                  <h3 className="font-semibold">专区信息</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {zoneConfig.extraFields.map((field) => {
                      const value = task.extra_fields?.[field.name];
                      console.log(`字段 ${field.name}:`, value);
                      if (!value) return null;
                      return (
                        <div key={field.name} className="space-y-1">
                          <div className="text-sm text-muted-foreground">{field.label}</div>
                          <div className="text-sm font-medium">
                            {field.type === 'textarea' ? (
                              <p className="whitespace-pre-wrap">{value}</p>
                            ) : (
                              <span>{value}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="py-5 border-y space-y-5">
              {/* 预算与状态主栏 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/10 p-2.5 rounded-xl">
                    <DollarSign className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-primary leading-tight">¥{task.budget}</div>
                    <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">任务预算</div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  {task.payment_status && (
                    <>
                      {task.payment_status === 'in_escrow' && (
                        <Badge className="bg-orange-500 hover:bg-orange-600 text-white border-none px-3 py-0.5 text-[11px]">
                          资金担保中
                        </Badge>
                      )}
                      {task.payment_status === 'settled' && (
                        <Badge className="bg-green-500 hover:bg-green-600 text-white border-none px-3 py-0.5 text-[11px]">
                          已结算
                        </Badge>
                      )}
                      {task.payment_status === 'refunded' && (
                        <Badge className="bg-blue-500 hover:bg-blue-600 text-white border-none px-3 py-0.5 text-[11px]">
                          已退款
                        </Badge>
                      )}
                      {task.payment_status === 'unpaid' && (
                        <Badge className="bg-red-500 hover:bg-red-600 text-white border-none px-3 py-0.5 text-[11px]">
                          未支付
                        </Badge>
                      )}
                    </>
                  )}
                  {task.quota_points_cost !== undefined && (
                    <div className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full font-medium">
                      接单消耗: {task.quota_points_cost}点
                    </div>
                  )}
                </div>
              </div>

              {/* 任务参数网格 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5 pt-1">
                <div className="flex items-center gap-2.5">
                  <div className="bg-muted p-1.5 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider leading-none">报名截止</div>
                    <div className={cn(
                      "text-sm font-semibold leading-tight",
                      isDeadlinePassed(task.deadline) && "text-muted-foreground",
                      isDeadlineSoon(task.deadline) && "text-destructive"
                    )}>
                      {formatDeadline(task.deadline)}
                    </div>
                  </div>
                </div>

                {task.expected_completion_hours && (
                  <div className="flex items-center gap-2.5">
                    <div className="bg-muted p-1.5 rounded-lg">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider leading-none">约定完成时间</div>
                      <div className="text-sm font-semibold text-primary leading-tight">
                        {formatCompletionTime(task.expected_completion_hours)}
                      </div>
                    </div>
                  </div>
                )}

                {(task.target_length || task.target_length_seconds) && (
                  <div className="flex items-center gap-2.5">
                    <div className="bg-muted p-1.5 rounded-lg">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider leading-none">目标时长</div>
                      <div className="text-sm font-semibold leading-tight">
                        {task.target_length_seconds 
                          ? formatDurationSeconds(task.target_length_seconds)
                          : task.target_length}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 参考资料 */}
            {(task.reference_videos?.length || task.reference_links?.length) && (
              <div className="space-y-4 pt-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <div className="w-1 h-4 bg-primary rounded-full" />
                  参考资料
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {task.reference_videos && task.reference_videos.length > 0 && (
                    <div className="space-y-2 bg-muted/40 p-3 rounded-xl border border-border/50">
                      <div className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider">参考视频</div>
                      <div className="space-y-1.5">
                        {task.reference_videos.map((url, index) => (
                          <a
                            key={index}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 group"
                          >
                            <Video className="w-3.5 h-3.5" />
                            <span className="group-hover:underline font-medium">查看参考视频 {index + 1}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {task.reference_links && task.reference_links.length > 0 && (
                    <div className="space-y-2 bg-muted/40 p-3 rounded-xl border border-border/50">
                      <div className="text-[11px] text-muted-foreground font-bold uppercase tracking-wider">参考链接</div>
                      <div className="space-y-1.5">
                        {task.reference_links.map((link, index) => (
                          <a
                            key={index}
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 group"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span className="group-hover:underline font-medium truncate">点击访问外部链接</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 发布者信息 */}
            {task.publisher && (
              <div className="space-y-2">
                <h3 className="font-semibold">发布者</h3>
                <div className="flex items-center gap-3">
                  <UserCreditPopover userId={task.publisher.id} role="publisher">
                    <div className="cursor-pointer">
                      <Avatar className="hover:ring-2 hover:ring-primary transition-all">
                        <AvatarImage src={task.publisher.avatar_url} />
                        <AvatarFallback>
                          <User className="w-4 h-4" />
                        </AvatarFallback>
                      </Avatar>
                    </div>
                  </UserCreditPopover>
                  <div className="flex-1">
                    <div className="font-medium">{formatUserDisplayName(task.publisher.nickname, task.publisher.phone)}</div>
                    <div className="text-sm text-muted-foreground">
                      {task.publisher.publisher_total_tasks}个任务
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 任务状态时间轴 */}
        {statusHistory.length > 0 && (
          <TaskStatusTimeline history={statusHistory} />
        )}

        {/* 申请者列表（仅发布者可见）*/}
        {isPublisher && applications.filter(app => app.status !== 'rejected').length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>申请者列表</CardTitle>
              <CardDescription>{applications.filter(app => app.status !== 'rejected').length}人申请</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {applications.filter(app => app.status !== 'rejected').map((application) => (
                <div
                  key={application.id}
                  className="flex items-center justify-between gap-3 p-3 border rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
                  onClick={() => {
                    setSelectedApplicant(application);
                    setApplicantDetailOpen(true);
                  }}
                >
                  {/* 左侧：基本信息 */}
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <Avatar className="w-10 h-10 shrink-0">
                      <AvatarImage src={application.creator?.avatar_url} />
                      <AvatarFallback>
                        <User className="w-5 h-5" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">
                        {formatUserDisplayName(application.creator?.nickname, application.creator?.phone)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {application.creator?.creator_total_tasks}单
                      </div>
                    </div>
                  </div>

                  {/* 右侧：状态 */}
                  <Badge 
                    variant="default"
                    className={
                      application.status === 'pending' 
                        ? 'bg-blue-500 hover:bg-blue-600 text-white shrink-0'
                        : application.status === 'accepted'
                        ? 'bg-green-500 hover:bg-green-600 text-white shrink-0'
                        : 'bg-red-500 hover:bg-red-600 text-white shrink-0'
                    }
                  >
                    {application.status === 'pending' ? '待处理' : 
                     application.status === 'accepted' ? '已接受' : '已拒绝'}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* 任务问答区 */}
        {task && (
          <TaskQASection taskId={task.id} publisherId={task.publisher_id} />
        )}

        {/* 申请者详情弹窗 */}
        <ApplicantDetailDialog
          application={selectedApplicant}
          open={applicantDetailOpen}
          onOpenChange={setApplicantDetailOpen}
          onAccept={() => selectedApplicant && handleAcceptApplication(selectedApplicant)}
          onReject={() => selectedApplicant && handleRejectApplication(selectedApplicant)}
          showActions={selectedApplicant?.status === 'pending'}
        />

        {/* 任务确认状态 */}
        {(task.status === 'in_progress' || task.status === 'submitted') && (
          <Card>
            <CardHeader>
              <CardTitle>任务进度</CardTitle>
              <CardDescription>
                {task.status === 'submitted' ? '创作者已提交作品，等待审核' : '双方确认后任务完成'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* 作品提交状态提示 */}
              {task.status === 'submitted' && (
                <div className="p-3 bg-primary/10 rounded-lg">
                  <p className="text-sm font-medium text-primary">
                    💡 创作者已提交作品，请进入聊天页面查看并审核
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className={cn(
                    "w-5 h-5",
                    task.publisher_confirmed ? "text-green-500" : "text-muted-foreground"
                  )} />
                  <span className={task.publisher_confirmed ? "text-green-600 font-medium" : "text-muted-foreground"}>
                    发布者{task.publisher_confirmed ? '已确认收到作品' : '待确认'}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className={cn(
                    "w-5 h-5",
                    task.creator_confirmed ? "text-green-500" : "text-muted-foreground"
                  )} />
                  <span className={task.creator_confirmed ? "text-green-600 font-medium" : "text-muted-foreground"}>
                    创作者{task.creator_confirmed ? '已确认完成任务' : '待确认'}
                  </span>
                </div>
              </div>

              {/* 确认按钮 */}
              {task.publisher_id === user?.id && !task.publisher_confirmed && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button className="w-full">
                      <CheckCircle className="w-4 h-4 mr-2" />
                      确认收到作品
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>确认收到作品？</AlertDialogTitle>
                      <AlertDialogDescription>
                        请确认您已收到创作者提交的作品。确认后，此操作不可撤销。
                        <br /><br />
                        <span className="text-foreground font-medium">
                          当双方都确认后，任务将标记为完成状态。
                        </span>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction onClick={handleConfirmTask}>
                        确认收到
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              {task.selected_creator_id === user?.id && !task.creator_confirmed && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button className="w-full">
                      <CheckCircle className="w-4 h-4 mr-2" />
                      确认完成任务
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>确认完成任务？</AlertDialogTitle>
                      <AlertDialogDescription>
                        请确认您已完成任务并提交了作品。确认后，此操作不可撤销。
                        <br /><br />
                        <span className="text-foreground font-medium">
                          当双方都确认后，任务将标记为完成状态。
                        </span>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>取消</AlertDialogCancel>
                      <AlertDialogAction onClick={handleConfirmTask}>
                        确认完成
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </CardContent>
          </Card>
        )}

        {/* 任务已完成 */}
        {task.status === 'completed' && (
          <Card>
            <CardContent className="py-6">
              <div className="flex items-center justify-center gap-2 text-green-600">
                <CheckCircle className="w-6 h-6" />
                <span className="text-lg font-medium">任务已完成</span>
              </div>
            </CardContent>
          </Card>
        )}

        {/* 平台已裁决完成 */}
        {task.status === 'arbitration_completed' && (
          <Card className="border-orange-200 bg-orange-50/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-700">
                <CheckCircle className="w-5 h-5" />
                平台已裁决完成
              </CardTitle>
              <CardDescription>
                本任务已经过平台仲裁处理，以下为最终裁决结果
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 裁决结论 */}
              <div className="bg-white rounded-lg p-4 border border-orange-100">
                <div className="text-sm text-muted-foreground mb-2">裁决结论</div>
                <div className="text-base leading-relaxed">
                  {task.arbitration_decision || '经平台裁定，任务已处理完成。'}
                </div>
              </div>

              {/* 执行结果 */}
              {task.arbitration_fund_distribution && (
                <div className="bg-white rounded-lg p-4 border border-orange-100">
                  <div className="text-sm text-muted-foreground mb-3">执行结果</div>
                  <div className="space-y-2">
                    {task.arbitration_fund_distribution.publisher_amount > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-sm">发布者退款</span>
                        <span className="font-medium text-green-600">
                          ¥{task.arbitration_fund_distribution.publisher_amount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {task.arbitration_fund_distribution.creator_amount > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-sm">创作者收款</span>
                        <span className="font-medium text-green-600">
                          ¥{task.arbitration_fund_distribution.creator_amount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {task.arbitration_fund_distribution.platform_fee > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">平台服务费</span>
                        <span className="text-sm text-muted-foreground">
                          ¥{task.arbitration_fund_distribution.platform_fee.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 裁决时间 */}
              {task.arbitration_completed_at && (
                <div className="text-sm text-muted-foreground">
                  裁决时间：{new Date(task.arbitration_completed_at).toLocaleString('zh-CN', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              )}

              {/* 最终提示 */}
              <div className="bg-orange-100/50 rounded-lg p-3 text-center">
                <p className="text-sm font-medium text-orange-800">
                  本裁决为最终处理结果
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* 操作按钮 */}
        {/* 仲裁完成状态下，隐藏所有操作按钮 */}
        {task.status !== 'arbitration_completed' && (
          <div className="space-y-3">
          {/* 编辑和取消任务按钮（发布者在published状态时可见）*/}
          {showEditAndCancel && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex-1">
                        <Button 
                          variant="outline" 
                          className="w-full" 
                          disabled={!canEditOrCancel}
                          {...(canEditOrCancel ? { asChild: true } : {})}
                        >
                          {canEditOrCancel ? (
                            <Link to={`/tasks/${task.id}/edit`}>编辑任务</Link>
                          ) : (
                            <span>编辑任务</span>
                          )}
                        </Button>
                      </div>
                    </TooltipTrigger>
                    {!canEditOrCancel && (
                      <TooltipContent>
                        <p>当前有 {task.applications_count} 位申请者，需先处理申请后才能编辑</p>
                      </TooltipContent>
                    )}
                  </Tooltip>
                </TooltipProvider>

                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex-1">
                        {canEditOrCancel ? (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="destructive" className="w-full">取消任务</Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>确认取消任务？</AlertDialogTitle>
                                <AlertDialogDescription>
                                  取消后任务将无法恢复，其他用户也无法申请此任务。
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>我再想想</AlertDialogCancel>
                                <AlertDialogAction onClick={handleCancelTask}>
                                  确认取消
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        ) : (
                          <Button variant="destructive" className="w-full" disabled>
                            取消任务
                          </Button>
                        )}
                      </div>
                    </TooltipTrigger>
                    {!canEditOrCancel && (
                      <TooltipContent>
                        <p>当前有 {task.applications_count} 位申请者，需先处理申请后才能取消</p>
                      </TooltipContent>
                    )}
                  </Tooltip>
                </TooltipProvider>
              </div>

              {/* 提示信息 */}
              {hasApplicants && (
                <div className="text-xs text-muted-foreground text-center bg-muted/50 rounded p-2">
                  💡 提示：您可以在申请者列表中拒绝所有申请者，然后即可编辑或取消任务
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {canApply && (
              <Button className="flex-1" asChild>
                <Link to={`/tasks/${task.id}/apply`}>申请任务</Link>
              </Button>
            )}
            
            {/* 聊天按钮：进行中、已提交、仲裁中、已完成（1个月内） */}
            {showChatButton && (
              <Button className="flex-1" asChild>
                <Link to={`/tasks/${task.id}/chat`}>
                  <MessageCircle className="w-4 h-4 mr-2" />
                  {task.status === 'submitted' && task.publisher_id === user?.id 
                    ? '查看并审核作品' 
                    : task.status === 'completed'
                    ? '售后沟通'
                    : '进入聊天'}
                </Link>
              </Button>
            )}

            {/* 取消申请按钮：进行中或仲裁中的任务，双方都可以申请取消 */}
            {(task.status === 'in_progress' || task.status === 'disputed') && 
             user && 
             (task.publisher_id === user.id || task.selected_creator_id === user.id) && (
              <Button 
                variant={cancellationRequest ? "outline" : "destructive"}
                onClick={() => setCancellationDialogOpen(true)}
                className="flex-1"
              >
                <XCircle className="w-4 h-4 mr-2" />
                {cancellationRequest 
                  ? cancellationRequest.status === 'pending'
                    ? '查看取消申请'
                    : '取消申请详情'
                  : '申请取消任务'}
              </Button>
            )}

            {/* 仲裁按钮：进行中、已提交作品、仲裁中状态下，任务双方都可以申请/撤销仲裁 */}
            {user && 
             (task.publisher_id === user.id || task.selected_creator_id === user.id) &&
             ['in_progress', 'submitted', 'disputed'].includes(task.status) && (
              <DisputeButton
                taskId={task.id}
                userId={user.id}
                taskTitle={task.title}
                taskStatus={task.status}
                userRole={task.publisher_id === user.id ? 'publisher' : 'creator'}
                variant="outline"
                className="flex-1"
                onDisputeCreated={loadTaskDetail}
              />
            )}

            {/* 任务已完成且未评价，显示评价按钮（仅任务双方可见） */}
            {task.status === 'completed' && 
             !hasReviewed && 
             user && 
             (task.publisher_id === user.id || task.selected_creator_id === user.id) && (
              <>
                <Button onClick={() => setReviewDialogOpen(true)} className="w-full">
                  去评价
                </Button>
                <AutoRatingNotice variant="compact" className="mt-2" />
              </>
            )}

            {/* 已评价提示（仅任务双方可见） */}
            {task.status === 'completed' && 
             hasReviewed && 
             user && 
             (task.publisher_id === user.id || task.selected_creator_id === user.id) && (
              <div className="text-center text-sm text-muted-foreground py-2">
                您已完成评价
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* 评价对话框 - 使用新信用系统 */}
      {task && user && id && (
        <RatingDialog
          open={reviewDialogOpen}
          onOpenChange={setReviewDialogOpen}
          taskId={id}
          rateeId={
            task.publisher_id === user.id
              ? task.selected_creator_id || ''
              : task.publisher_id
          }
          rateeName={
            task.publisher_id === user.id
              ? formatUserDisplayName(task.selected_creator?.nickname, task.selected_creator?.phone) || '创作者'
              : formatUserDisplayName(task.publisher?.nickname, task.publisher?.phone) || '发布者'
          }
          raterRole={task.publisher_id === user.id ? 'publisher' : 'creator'}
          onSuccess={handleRatingSuccess}
        />
      )}

      {/* 取消申请对话框 */}
      {user && (
        <CancellationDialog
          open={cancellationDialogOpen}
          onOpenChange={setCancellationDialogOpen}
          cancellationRequest={cancellationRequest}
          currentUserId={user.id}
          onSubmit={handleCreateCancellationRequest}
          onRespond={handleRespondToCancellationRequest}
        />
      )}
    </MainLayout>
  );
}
