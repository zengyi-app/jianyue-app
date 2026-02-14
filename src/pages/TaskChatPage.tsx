import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import RatingDialog from '@/components/credit/RatingDialog';
import { SubmissionDialog } from '@/components/SubmissionDialog';
import { ReviewSubmissionDialog } from '@/components/ReviewSubmissionDialog';
import { SubmissionHistory } from '@/components/SubmissionHistory';
import { supabase } from '@/db/supabase';
import { 
  getTask, 
  getTaskChats, 
  sendMessage, 
  confirmTask, 
  hasUserRatedTask, 
  createSubmission,
  getLatestSubmission,
  getTaskSubmissions,
  reviewSubmission,
  updateTask,
  uploadChatImage,
  uploadChatVideo,
  uploadSubmissionFile,
} from '@/db/api';
import { 
  notifyWorkSubmitted, 
  notifyReviewPassed, 
  notifyNeedRevision,
  notifyTaskConfirmed,
  notifyReviewReceived
} from '@/utils/notifications';
import { formatUserDisplayName } from '@/utils/format';
import type { Task, TaskChat, TaskSubmission } from '@/types/types';
import { ArrowLeft, Send, User, CheckCircle, Upload, FileCheck, Image as ImageIcon, Video as VideoIcon, X, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function TaskChatPage() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [chats, setChats] = useState<TaskChat[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // 文件上传相关状态
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // 作品提交相关状态
  const [submissionDialogOpen, setSubmissionDialogOpen] = useState(false);
  const [reviewSubmissionDialogOpen, setReviewSubmissionDialogOpen] = useState(false);
  const [latestSubmission, setLatestSubmission] = useState<TaskSubmission | null>(null);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [showSubmissionHistory, setShowSubmissionHistory] = useState(false);

  // 跟踪是否是初次加载
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  
  // 跟踪是否显示评价提示横幅
  const [showRatingBanner, setShowRatingBanner] = useState(false);

  useEffect(() => {
    if (user && id) {
      loadData();
      
      // 订阅 Supabase Realtime，监听新消息
      const channel = supabase
        .channel(`task_chat_${id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'task_chats',
            filter: `task_id=eq.${id}`,
          },
          (payload) => {
            console.log('用户端收到新消息:', payload);
            // Realtime 推送的数据不包含关联的 sender 信息
            // 需要重新加载完整的聊天记录
            loadChats();
          }
        )
        .subscribe();

      // 清理订阅
      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user, id]);

  useEffect(() => {
    // 初次加载时总是滚动到底部
    if (isInitialLoad && chats.length > 0) {
      scrollToBottom(true);
      setIsInitialLoad(false);
    } else {
      // 后续更新时，只有用户在底部附近才自动滚动
      scrollToBottom(false);
    }
  }, [chats]);

  const loadData = async () => {
    if (!user || !id) return;
    
    setLoading(true);
    try {
      const [taskData, chatsData, latestSubmissionData, submissionsData] = await Promise.all([
        getTask(id),
        getTaskChats(id, user.id),
        getLatestSubmission(id),
        getTaskSubmissions(id),
      ]);
      setTask(taskData);
      setChats(chatsData);
      setLatestSubmission(latestSubmissionData);
      setSubmissions(submissionsData);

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
      console.error('加载数据失败:', error);
      toast.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const loadChats = async () => {
    if (!user || !id) return;
    
    try {
      const chatsData = await getTaskChats(id, user.id);
      setChats(chatsData);
    } catch (error) {
      console.error('刷新聊天记录失败:', error);
    }
  };

  // 检查用户是否在聊天容器底部附近（距离底部100px以内）
  const isNearBottom = () => {
    if (!chatContainerRef.current) return true;
    
    const container = chatContainerRef.current;
    const threshold = 100; // 距离底部100px以内认为是在底部
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    
    return distanceFromBottom <= threshold;
  };

  // 滚动到底部
  // force: true 表示强制滚动（用户发送消息时），false 表示智能滚动（仅当用户在底部时）
  const scrollToBottom = (force: boolean = false) => {
    if (force || isNearBottom()) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !id || !task) return;
    if (!message.trim() && !selectedFile) return;

    // 确定接收者
    const receiverId = task.publisher_id === user.id 
      ? task.selected_creator_id 
      : task.publisher_id;

    if (!receiverId) {
      toast.error('无法发送消息');
      return;
    }

    setSending(true);
    try {
      let mediaUrl: string | undefined;
      let messageType: 'text' | 'image' | 'video' = 'text';

      // 如果有文件，先上传
      if (selectedFile) {
        setUploading(true);
        const fileType = selectedFile.type;
        
        if (fileType.startsWith('image/')) {
          mediaUrl = await uploadChatImage(selectedFile, user.id);
          messageType = 'image';
        } else if (fileType.startsWith('video/')) {
          mediaUrl = await uploadChatVideo(selectedFile, user.id);
          messageType = 'video';
        }
        setUploading(false);
      }

      await sendMessage({
        task_id: id,
        sender_id: user.id,
        receiver_id: receiverId,
        message: message.trim() || undefined,
        message_type: messageType,
        media_url: mediaUrl,
        sender_type: 'user', // 普通用户消息
      });

      setMessage('');
      setSelectedFile(null);
      setFilePreview(null);
      await loadChats();
      
      // 发送消息后强制滚动到底部
      setTimeout(() => scrollToBottom(true), 100);
    } catch (error) {
      console.error('发送消息失败:', error);
      toast.error('发送消息失败');
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  // 处理图片选择
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件');
      return;
    }

    // 验证文件大小（5MB）
    if (file.size > 5 * 1024 * 1024) {
      toast.error('图片大小不能超过 5MB');
      return;
    }

    setSelectedFile(file);
    
    // 生成预览
    const reader = new FileReader();
    reader.onload = (e) => {
      setFilePreview(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // 处理视频选择
  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件类型
    if (!file.type.startsWith('video/')) {
      toast.error('请选择视频文件');
      return;
    }

    // 验证文件大小（50MB）
    if (file.size > 50 * 1024 * 1024) {
      toast.error('视频大小不能超过 50MB');
      return;
    }

    setSelectedFile(file);
    
    // 生成预览
    const reader = new FileReader();
    reader.onload = (e) => {
      setFilePreview(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  // 取消文件选择
  const handleCancelFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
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
          await notifyTaskConfirmed(
            receiverId,
            id,
            task.title,
            role
          );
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

      loadData(); // 重新加载数据
    } catch (error) {
      console.error('确认任务失败:', error);
      const errorMessage = error instanceof Error ? error.message : '确认任务失败';
      toast.error(errorMessage);
    }
  };

  // 提交作品
  const handleSubmitWork = async (submissionUrl: string, description: string) => {
    if (!user || !id || !task) return;

    try {
      // 创建提交记录
      await createSubmission({
        task_id: id,
        creator_id: user.id,
        submission_url: submissionUrl,
        description: description || undefined,
      });

      // 更新任务状态为 submitted，并记录提交时间
      await updateTask(id, { 
        status: 'submitted',
        work_submitted_at: new Date().toISOString(),
      });

      toast.success('作品提交成功');

      // 发送通知给发布者
      try {
        console.log('[提交作品] 开始发送通知流程');
        console.log('[提交作品] 发布者ID:', task.publisher_id);
        console.log('[提交作品] 任务ID:', id);
        console.log('[提交作品] 任务标题:', task.title);
        console.log('[提交作品] Profile:', profile);
        
        const creatorName = formatUserDisplayName(profile?.nickname, profile?.phone) || '创作者';
        console.log('[提交作品] 创作者名称:', creatorName);
        console.log('[提交作品] 准备调用 notifyWorkSubmitted');
        
        await notifyWorkSubmitted(
          task.publisher_id,
          id,
          task.title,
          creatorName
        );
        
        console.log('[提交作品] notifyWorkSubmitted 调用成功');
      } catch (notificationError) {
        console.error('[提交作品] ❌ 发送通知失败:', notificationError);
        console.error('[提交作品] ❌ 错误详情:', notificationError);
      }

      // 重新加载数据
      loadData();
    } catch (error) {
      console.error('提交作品失败:', error);
      toast.error('提交作品失败，请重试');
      throw error;
    }
  };

  // 确认作品
  const handleApproveSubmission = async (feedback?: string) => {
    if (!user || !id || !task || !latestSubmission) return;

    try {
      // 更新提交状态为 approved
      await reviewSubmission(latestSubmission.id, 'approved', feedback);

      toast.success('作品已确认');

      // 发送通知给创作者
      try {
        await notifyReviewPassed(
          task.selected_creator_id!,
          id,
          task.title
        );
      } catch (notificationError) {
        console.error('发送通知失败:', notificationError);
      }

      // 重新加载数据
      loadData();
    } catch (error) {
      console.error('确认作品失败:', error);
      toast.error('确认作品失败，请重试');
      throw error;
    }
  };

  // 退回作品
  const handleRejectSubmission = async (feedback: string) => {
    if (!user || !id || !task || !latestSubmission) return;

    try {
      // 更新提交状态为 rejected
      await reviewSubmission(latestSubmission.id, 'rejected', feedback);

      // 更新任务状态回到 in_progress
      await updateTask(id, { status: 'in_progress' });

      toast.success('作品已退回');

      // 发送通知给创作者
      try {
        await notifyNeedRevision(
          task.selected_creator_id!,
          id,
          task.title,
          feedback
        );
      } catch (notificationError) {
        console.error('发送通知失败:', notificationError);
      }

      // 重新加载数据
      loadData();
    } catch (error) {
      console.error('退回作品失败:', error);
      toast.error('退回作品失败，请重试');
      throw error;
    }
  };

  // 提交评价
  // 评价成功回调
  const handleRatingSuccess = () => {
    setHasReviewed(true);
    setShowRatingBanner(false); // 隐藏评价提示横幅
    setReviewDialogOpen(false); // 关闭评价对话框
    loadData();
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="p-4 flex items-center justify-center min-h-[50vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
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

  // 检查是否有权限聊天
  const isTaskParticipant = task.publisher_id === user?.id || task.selected_creator_id === user?.id;
  
  // 计算任务完成后是否在1个月内
  const isWithinOneMonth = () => {
    if (task.status !== 'completed') return false;
    const completedTime = new Date(task.updated_at);
    const oneMonthLater = new Date(completedTime);
    oneMonthLater.setMonth(oneMonthLater.getMonth() + 1);
    return new Date() < oneMonthLater;
  };

  // 允许聊天的条件：
  // 1. 任务进行中、已提交、仲裁中、仲裁完成
  // 2. 任务已完成但在1个月内
  const canChat = isTaskParticipant && (
    task.status === 'in_progress' || 
    task.status === 'submitted' || 
    task.status === 'disputed' ||
    task.status === 'arbitration_completed' ||
    (task.status === 'completed' && isWithinOneMonth())
  );

  // 聊天通道已过期
  const isChatExpired = task.status === 'completed' && !isWithinOneMonth();

  if (!canChat) {
    return (
      <MainLayout>
        <div className="p-4">
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground">
                {isChatExpired 
                  ? '聊天通道已关闭（任务完成超过1个月）' 
                  : '只有任务匹配成功后才能聊天'}
              </p>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  // 判断用户角色
  const isPublisher = task.publisher_id === user?.id;
  const isCreator = task.selected_creator_id === user?.id;

  // 判断是否可以提交作品（创作者，任务状态为 in_progress 或 submitted）
  const canSubmitWork = isCreator && (task.status === 'in_progress' || task.status === 'submitted');

  // 判断是否可以审核作品（发布者，任务状态为 submitted，且有待审核的提交）
  const canReviewWork = isPublisher && task.status === 'submitted' && latestSubmission?.status === 'pending';

  // 判断是否可以确认任务完成（需要先确认作品）
  const canConfirmTask = latestSubmission?.status === 'approved';

  return (
    <MainLayout>
      <div className="flex flex-col h-[calc(100vh-4rem)]">
        {/* 头部 */}
        <div className="p-4 border-b bg-card">
          <div className="flex items-center gap-3 mb-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="flex-1">
              <h1 className="font-bold">{task.title}</h1>
              <p className="text-sm text-muted-foreground">任务聊天</p>
            </div>
          </div>

          {/* 任务完成后的提示 */}
          {task.status === 'completed' && isWithinOneMonth() && (
            <div className="mb-3 p-3 bg-primary/10 border border-primary/20 rounded-lg">
              <p className="text-sm text-primary">
                ✓ 任务已完成，该聊天通道在任务完成后为您保留一个月，方便售后沟通
              </p>
            </div>
          )}
          {/* 仲裁中的提示 */}
          {task.status === 'disputed' && (
            <div className="mb-3 p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-destructive" />
                <p className="text-sm text-destructive font-medium">
                  ⚖️ 该任务正在仲裁处理中，平台管理员可能会介入查看聊天记录。请保持文明沟通。
                </p>
              </div>
            </div>
          )}

          {/* 仲裁完成后的提示 */}
          {task.status === 'arbitration_completed' && (
            <div className="mb-3 p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-lg">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-600" />
                <p className="text-sm text-green-700 dark:text-green-300 font-medium">
                  ✓ 平台仲裁已完成，双方可进行收尾沟通。
                </p>
              </div>
            </div>
          )}

          {/* 评价提示横幅 */}
          {showRatingBanner && !hasReviewed && task.status === 'completed' && (
            <div className="mb-3 p-3 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-orange-900 dark:text-orange-100">
                    ⭐ 任务已完成，请为对方评价
                  </p>
                  <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                    您的评价将帮助其他用户做出更好的选择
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

          {/* 作品提交状态和操作 */}
          {(task.status === 'in_progress' || task.status === 'submitted') && (
            <div className="space-y-2">
              {/* 创作者视角 */}
              {isCreator && (
                <>
                  {/* 显示最新提交状态 */}
                  {latestSubmission && (
                    <div className="p-3 bg-muted rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">作品提交状态</span>
                        {latestSubmission.status === 'pending' && (
                          <Badge variant="secondary">待审核</Badge>
                        )}
                        {latestSubmission.status === 'approved' && (
                          <Badge className="bg-green-500">已确认</Badge>
                        )}
                        {latestSubmission.status === 'rejected' && (
                          <Badge variant="destructive">已退回</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        第 {latestSubmission.version} 版 · {new Date(latestSubmission.created_at).toLocaleString('zh-CN')}
                      </p>
                      {latestSubmission.feedback && (
                        <div className="text-xs bg-background p-2 rounded">
                          <p className="text-muted-foreground mb-1">反馈意见：</p>
                          <p>{latestSubmission.feedback}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 提交/重新提交作品按钮 */}
                  {canSubmitWork && (
                    <Button 
                      size="sm" 
                      className="w-full"
                      onClick={() => setSubmissionDialogOpen(true)}
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      {latestSubmission ? '重新提交作品' : '提交作品'}
                    </Button>
                  )}

                  {/* 查看提交历史 */}
                  {submissions.length > 0 && (
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="w-full"
                      onClick={() => setShowSubmissionHistory(!showSubmissionHistory)}
                    >
                      <FileCheck className="w-4 h-4 mr-2" />
                      {showSubmissionHistory ? '隐藏' : '查看'}提交历史
                    </Button>
                  )}
                </>
              )}

              {/* 发布者视角 */}
              {isPublisher && (
                <>
                  {/* 显示最新提交状态 */}
                  {latestSubmission && (
                    <div className="p-3 bg-muted rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">创作者提交状态</span>
                        {latestSubmission.status === 'pending' && (
                          <Badge variant="secondary">待审核</Badge>
                        )}
                        {latestSubmission.status === 'approved' && (
                          <Badge className="bg-green-500">已确认</Badge>
                        )}
                        {latestSubmission.status === 'rejected' && (
                          <Badge variant="destructive">已退回</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        第 {latestSubmission.version} 版 · {new Date(latestSubmission.created_at).toLocaleString('zh-CN')}
                      </p>
                    </div>
                  )}

                  {/* 审核作品按钮 */}
                  {canReviewWork && (
                    <Button 
                      size="sm" 
                      className="w-full"
                      onClick={() => setReviewSubmissionDialogOpen(true)}
                    >
                      <FileCheck className="w-4 h-4 mr-2" />
                      查看并审核作品
                    </Button>
                  )}

                  {/* 查看提交历史 */}
                  {submissions.length > 0 && (
                    <Button 
                      size="sm" 
                      variant="outline"
                      className="w-full"
                      onClick={() => setShowSubmissionHistory(!showSubmissionHistory)}
                    >
                      <FileCheck className="w-4 h-4 mr-2" />
                      {showSubmissionHistory ? '隐藏' : '查看'}提交历史
                    </Button>
                  )}
                </>
              )}
            </div>
          )}

          {/* 任务确认状态（只在作品已确认后显示） */}
          {canConfirmTask && (task.status === 'in_progress' || task.status === 'submitted') && (
            <div className="space-y-2 mt-2">
              <div className="flex items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                  <CheckCircle className={cn(
                    "w-4 h-4",
                    task.publisher_confirmed ? "text-green-500" : "text-muted-foreground"
                  )} />
                  <span className={task.publisher_confirmed ? "text-green-600" : "text-muted-foreground"}>
                    发布者{task.publisher_confirmed ? '已确认' : '待确认'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle className={cn(
                    "w-4 h-4",
                    task.creator_confirmed ? "text-green-500" : "text-muted-foreground"
                  )} />
                  <span className={task.creator_confirmed ? "text-green-600" : "text-muted-foreground"}>
                    创作者{task.creator_confirmed ? '已确认' : '待确认'}
                  </span>
                </div>
              </div>

              {/* 确认按钮 */}
              {isPublisher && !task.publisher_confirmed && (
                <Button 
                  size="sm" 
                  className="w-full"
                  onClick={handleConfirmTask}
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  确认任务完成
                </Button>
              )}
              {isCreator && !task.creator_confirmed && (
                <Button 
                  size="sm" 
                  className="w-full"
                  onClick={handleConfirmTask}
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  确认任务完成
                </Button>
              )}
            </div>
          )}

          {/* 任务已完成提示 */}
          {task.status === 'completed' && (
            <Badge className="w-full justify-center" variant="default">
              <CheckCircle className="w-4 h-4 mr-2" />
              任务已完成
            </Badge>
          )}
        </div>

        {/* 聊天记录 */}
        <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {chats.length === 0 ? (
            <div className="text-center text-muted-foreground py-12">
              暂无消息，开始聊天吧
            </div>
          ) : (
            chats.map((chat) => {
              const isMe = chat.sender_id === user?.id;
              const isAdmin = chat.sender_type === 'admin';
              
              // 管理员消息特殊样式
              if (isAdmin) {
                return (
                  <div key={chat.id} className="flex flex-col items-center my-4">
                    <div className="w-full max-w-2xl mx-auto">
                      <div className="flex items-center justify-center gap-2 mb-2">
                        <Badge variant="default" className="bg-primary">
                          <Shield className="w-3 h-3 mr-1" />
                          平台仲裁员
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {new Date(chat.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="bg-primary/10 border-2 border-primary/30 rounded-lg p-4">
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                          {chat.message}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              }
              
              // 普通用户消息
              return (
                <div
                  key={chat.id}
                  className={cn(
                    'flex gap-3',
                    isMe ? 'flex-row-reverse' : 'flex-row'
                  )}
                >
                  <Avatar className="w-8 h-8 shrink-0">
                    <AvatarImage src={chat.sender?.avatar_url} />
                    <AvatarFallback>
                      <User className="w-4 h-4" />
                    </AvatarFallback>
                  </Avatar>
                  <div
                    className={cn(
                      'max-w-[70%] space-y-1',
                      isMe ? 'items-end' : 'items-start'
                    )}
                  >
                    <div className="text-xs text-muted-foreground">
                      {formatUserDisplayName(chat.sender?.nickname, chat.sender?.phone)}
                    </div>
                    <div
                      className={cn(
                        'rounded-lg overflow-hidden',
                        isMe
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted'
                      )}
                    >
                      {/* 文本消息 */}
                      {chat.message_type === 'text' && chat.message && (
                        <p className="text-sm whitespace-pre-wrap break-words px-4 py-2">{chat.message}</p>
                      )}
                      
                      {/* 图片消息 */}
                      {chat.message_type === 'image' && chat.media_url && (
                        <div className="space-y-2">
                          <img 
                            src={chat.media_url} 
                            alt="聊天图片" 
                            className="max-w-full max-h-64 rounded cursor-pointer"
                            onClick={() => window.open(chat.media_url, '_blank')}
                          />
                          {chat.message && (
                            <p className="text-sm whitespace-pre-wrap break-words px-4 pb-2">{chat.message}</p>
                          )}
                        </div>
                      )}
                      
                      {/* 视频消息 */}
                      {chat.message_type === 'video' && chat.media_url && (
                        <div className="space-y-2">
                          <video 
                            src={chat.media_url} 
                            controls 
                            className="max-w-full max-h-64 rounded"
                          />
                          {chat.message && (
                            <p className="text-sm whitespace-pre-wrap break-words px-4 pb-2">{chat.message}</p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(chat.created_at).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 输入框 */}
        <div className="p-4 border-t bg-card space-y-2">
          {/* 文件预览 */}
          {filePreview && selectedFile && (
            <div className="relative inline-block">
              {selectedFile.type.startsWith('image/') ? (
                <img 
                  src={filePreview} 
                  alt="预览" 
                  className="max-h-32 rounded border"
                />
              ) : (
                <video 
                  src={filePreview} 
                  className="max-h-32 rounded border"
                />
              )}
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0"
                onClick={handleCancelFile}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          )}

          <form onSubmit={handleSend} className="flex gap-2">
            {/* 隐藏的文件输入 */}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/gif,image/webp"
              className="hidden"
              onChange={handleImageSelect}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={handleVideoSelect}
            />

            {/* 图片按钮 */}
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={sending || uploading || !!selectedFile}
              onClick={() => imageInputRef.current?.click()}
            >
              <ImageIcon className="w-4 h-4" />
            </Button>

            {/* 视频按钮 */}
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={sending || uploading || !!selectedFile}
              onClick={() => videoInputRef.current?.click()}
            >
              <VideoIcon className="w-4 h-4" />
            </Button>

            {/* 文本输入框 */}
            <Input
              placeholder="输入消息..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={sending || uploading}
              className="flex-1"
            />

            {/* 发送按钮 */}
            <Button 
              type="submit" 
              disabled={sending || uploading || (!message.trim() && !selectedFile)}
            >
              {uploading ? (
                <span className="text-xs">上传中...</span>
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </form>
        </div>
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

      {/* 作品提交对话框 */}
      <SubmissionDialog
        open={submissionDialogOpen}
        onOpenChange={setSubmissionDialogOpen}
        onSubmit={handleSubmitWork}
        onFileUpload={async (file) => {
          if (!user || !id) throw new Error('用户未登录或任务ID缺失');
          return await uploadSubmissionFile(file, user.id, id);
        }}
        version={latestSubmission ? latestSubmission.version + 1 : 1}
        isResubmit={!!latestSubmission}
      />

      {/* 作品审核对话框 */}
      <ReviewSubmissionDialog
        open={reviewSubmissionDialogOpen}
        onOpenChange={setReviewSubmissionDialogOpen}
        submission={latestSubmission}
        onApprove={handleApproveSubmission}
        onReject={handleRejectSubmission}
      />

      {/* 提交历史 */}
      {showSubmissionHistory && submissions.length > 0 && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-background border rounded-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div className="sticky top-0 bg-background border-b p-4 flex items-center justify-between">
              <h2 className="font-bold">提交历史</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowSubmissionHistory(false)}
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </div>
            <div className="p-4">
              <SubmissionHistory
                submissions={submissions}
                onViewSubmission={(submission) => {
                  setLatestSubmission(submission);
                  setReviewSubmissionDialogOpen(true);
                  setShowSubmissionHistory(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
