import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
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
import { getMyPublishedTasks, getMyApplications, cancelApplication, getTaskStatusForUser, refundUserQuotaPoints } from '@/db/api';
import type { Task, TaskApplication } from '@/types/types';
import { Clock, DollarSign, X } from 'lucide-react';
import { toast } from 'sonner';
import { TaskStatusBadge } from '@/components/TaskStatusBadge';

export default function MyTasksPage() {
  const { user } = useAuth();
  const [publishedTasks, setPublishedTasks] = useState<Task[]>([]);
  const [applications, setApplications] = useState<TaskApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<TaskApplication | null>(null);

  useEffect(() => {
    if (user) {
      loadMyTasks();
    }
  }, [user]);

  const loadMyTasks = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      const [published, applied] = await Promise.all([
        getMyPublishedTasks(user.id),
        getMyApplications(user.id),
      ]);
      setPublishedTasks(published);
      setApplications(applied);
    } catch (error) {
      console.error('加载任务失败:', error);
      toast.error('加载任务失败');
    } finally {
      setLoading(false);
    }
  };

  const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      published: '可申请',
      in_progress: '进行中',
      submitted: '已提交作品',
      completed: '已完成',
      cancelled: '已取消',
      pending: '等待选择',
      accepted: '已接受',
      rejected: '已拒绝',
      disputed: '仲裁中',
      arbitration_completed: '平台已裁决完成',
    };
    return statusMap[status] || status;
  };

  const getStatusVariant = (status: string) => {
    if (status === 'published' || status === 'accepted' || status === 'disputed') return 'default';
    if (status === 'in_progress' || status === 'pending' || status === 'submitted') return 'secondary';
    if (status === 'completed') return 'outline';
    return 'destructive';
  };

  // 打开取消申请对话框
  const handleOpenCancelDialog = (application: TaskApplication, e: React.MouseEvent) => {
    e.preventDefault(); // 阻止 Link 跳转
    e.stopPropagation();
    setSelectedApplication(application);
    setCancelDialogOpen(true);
  };

  // 确认取消申请
  const handleConfirmCancel = async () => {
    if (!selectedApplication || !user) return;

    try {
      // 取消申请
      await cancelApplication(
        selectedApplication.id,
        selectedApplication.task_id,
        user.id
      );
      
      // 返还额度点
      if (selectedApplication.task) {
        const taskCost = selectedApplication.task.quota_points_cost || 1;
        try {
          await refundUserQuotaPoints(user.id, selectedApplication.task_id, taskCost);
          console.log(`已返还 ${taskCost} 个额度点`);
        } catch (refundError) {
          console.error('返还额度点失败:', refundError);
          // 不影响取消申请的成功提示
        }
      }
      
      toast.success('已取消申请，额度已释放');
      setCancelDialogOpen(false);
      setSelectedApplication(null);
      loadMyTasks(); // 重新加载数据
    } catch (error) {
      console.error('取消申请失败:', error);
      toast.error('取消申请失败');
    }
  };

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <h1 className="text-2xl font-bold">我的任务</h1>

        {/* 标签页 */}
        <Tabs defaultValue="published" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="published">我发布的</TabsTrigger>
            <TabsTrigger value="applied">我申请的</TabsTrigger>
          </TabsList>

          {/* 我发布的任务 */}
          <TabsContent value="published" className="space-y-3 mt-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-16 w-full bg-gray-200 dark:bg-gray-800" />
                  </CardContent>
                </Card>
              ))
            ) : publishedTasks.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  暂无发布的任务
                </CardContent>
              </Card>
            ) : (
              publishedTasks.map((task) => (
                <Link key={task.id} to={`/tasks/${task.id}`}>
                  <Card className="hover:shadow-md transition-shadow">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg line-clamp-1">{task.title}</CardTitle>
                        <TaskStatusBadge 
                          status={user ? getTaskStatusForUser(task, user.id) : task.status} 
                        />
                      </div>
                      <CardDescription className="line-clamp-2">
                        {task.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4 text-sm">
                        <div className="flex items-center gap-1 text-primary font-semibold">
                          <DollarSign className="w-4 h-4" />
                          <span>¥{task.budget}</span>
                        </div>
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Clock className="w-4 h-4" />
                          <span>{new Date(task.deadline).toLocaleDateString()}</span>
                        </div>
                        {task.status === 'published' && (
                          <Badge variant="secondary">
                            {task.applications_count}/{task.max_applications}人申请
                          </Badge>
                        )}
                      </div>
                      {/* 任务编号 */}
                      {task.task_number && (
                        <div className="mt-2 text-xs text-muted-foreground">
                          编号：{task.task_number}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              ))
            )}
          </TabsContent>

          {/* 我申请的任务 */}
          <TabsContent value="applied" className="space-y-3 mt-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-16 w-full bg-gray-200 dark:bg-gray-800" />
                  </CardContent>
                </Card>
              ))
            ) : applications.filter(app => app.status !== 'rejected' && app.status !== 'cancelled').length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-muted-foreground">
                  暂无申请的任务
                </CardContent>
              </Card>
            ) : (
              applications
                .filter(app => app.status !== 'rejected' && app.status !== 'cancelled')
                .map((application) => (
                  <Card key={application.id} className="hover:shadow-md transition-shadow">
                    <Link to={`/tasks/${application.task_id}`}>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-lg line-clamp-1">
                            {application.task?.title}
                          </CardTitle>
                          <div className="flex items-center gap-2 shrink-0">
                            <TaskStatusBadge 
                              status={application.task && user 
                                ? getTaskStatusForUser(application.task, user.id, application) 
                                : application.status
                              } 
                            />
                            {/* 仅 pending 状态显示取消按钮 */}
                            {application.status === 'pending' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={(e) => handleOpenCancelDialog(application, e)}
                              >
                                <X className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <CardDescription className="line-clamp-2">
                          {application.task?.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center gap-4 text-sm">
                          {application.task && (
                            <>
                              <div className="flex items-center gap-1 text-primary font-semibold">
                                <DollarSign className="w-4 h-4" />
                                <span>¥{application.task.budget}</span>
                              </div>
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <Clock className="w-4 h-4" />
                                <span>{new Date(application.task.deadline).toLocaleDateString()}</span>
                              </div>
                            </>
                          )}
                        </div>
                        {/* 任务编号 */}
                        {application.task?.task_number && (
                          <div className="mt-2 text-xs text-muted-foreground">
                            编号：{application.task.task_number}
                          </div>
                        )}
                      </CardContent>
                    </Link>
                  </Card>
                ))
            )}
          </TabsContent>
        </Tabs>

        {/* 取消申请确认对话框 */}
        <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>确认取消申请</AlertDialogTitle>
              <AlertDialogDescription>
                确定要取消对「{selectedApplication?.task?.title}」的申请吗？
                <br />
                取消后，您的任务额度将立即释放。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>我再想想</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmCancel}>
                确认取消
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </MainLayout>
  );
}
