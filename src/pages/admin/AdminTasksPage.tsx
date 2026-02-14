/**
 * 任务与订单监控系统 - 列表页
 */
import { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  getTasksList,
  getTaskMonitorStats,
  getAbnormalTasks,
  forceCancelTask,
} from '@/db/admin';
import type { TaskListItem, TaskMonitorStats, AbnormalTask } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  Briefcase,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  Search,
  Eye,
  Ban,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';

export default function AdminTasksPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'all' | 'abnormal'>('all');
  const [tasks, setTasks] = useState<TaskListItem[]>([]);
  const [abnormalTasks, setAbnormalTasks] = useState<AbnormalTask[]>([]);
  const [stats, setStats] = useState<TaskMonitorStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 筛选条件
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  
  // 强制取消对话框
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskListItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, [activeTab, statusFilter]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      if (activeTab === 'all') {
        const [tasksData, statsData] = await Promise.all([
          getTasksList({ 
            status: statusFilter === 'all' ? undefined : statusFilter, 
            limit: 50 
          }),
          getTaskMonitorStats(),
        ]);
        setTasks(tasksData);
        setStats(statsData);
      } else {
        const [abnormalData, statsData] = await Promise.all([
          getAbnormalTasks({ limit: 50 }),
          getTaskMonitorStats(),
        ]);
        setAbnormalTasks(abnormalData);
        setStats(statsData);
      }
    } catch (error) {
      console.error('加载任务数据失败:', error);
      toast.error('加载任务数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchText.trim()) {
      loadData();
      return;
    }

    try {
      setLoading(true);
      const tasksData = await getTasksList({ 
        search: searchText,
        status: statusFilter === 'all' ? undefined : statusFilter,
        limit: 50 
      });
      setTasks(tasksData);
    } catch (error) {
      console.error('搜索失败:', error);
      toast.error('搜索失败');
    } finally {
      setLoading(false);
    }
  };

  const handleForceCancelTask = async () => {
    if (!selectedTask || !cancelReason.trim()) {
      toast.error('请填写取消原因');
      return;
    }

    try {
      setSubmitting(true);
      await forceCancelTask(selectedTask.id, cancelReason);
      toast.success('任务已强制取消');
      setShowCancelDialog(false);
      setSelectedTask(null);
      setCancelReason('');
      loadData();
    } catch (error) {
      console.error('强制取消失败:', error);
      toast.error('强制取消失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      published: '待接取',
      in_progress: '进行中',
      submitted: '待验收',
      completed: '已完成',
      cancelled: '已取消',
      disputed: '仲裁中',
      arbitration_completed: '裁决完成',
    };
    return statusMap[status] || status;
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'completed':
        return 'default';
      case 'cancelled':
        return 'destructive';
      case 'disputed':
        return 'default'; // 使用默认深色，区别于红色的已取消
      case 'in_progress':
      case 'submitted':
      case 'arbitration_completed':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getPaymentStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      pending: '待支付',
      frozen: '已冻结',
      completed: '已结算',
      refunded: '已退款',
    };
    return statusMap[status] || status;
  };

  if (loading && !stats) {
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
          <h1 className="text-3xl font-bold">任务监控</h1>
          <p className="text-muted-foreground mt-2">监控平台任务状态，识别异常情况</p>
        </div>

        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">总任务数</p>
                    <p className="text-2xl font-bold">{stats.total_tasks}</p>
                  </div>
                  <Briefcase className="w-8 h-8 text-primary" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">进行中</p>
                    <p className="text-2xl font-bold">{stats.active_tasks}</p>
                  </div>
                  <Clock className="w-8 h-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">异常任务</p>
                    <p className="text-2xl font-bold text-red-600">{stats.abnormal_tasks}</p>
                  </div>
                  <AlertTriangle className="w-8 h-8 text-red-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">今日完成</p>
                    <p className="text-2xl font-bold text-green-600">{stats.today_completed}</p>
                  </div>
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* 任务列表 */}
        <Card>
          <CardHeader>
            <CardTitle>任务列表</CardTitle>
            <CardDescription>查看和管理平台所有任务</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="all">
                  全部任务
                  {stats && (
                    <Badge variant="secondary" className="ml-2">
                      {stats.total_tasks}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="abnormal">
                  异常任务
                  {stats && stats.abnormal_tasks > 0 && (
                    <Badge variant="destructive" className="ml-2">
                      {stats.abnormal_tasks}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value="all" className="mt-6 space-y-4">
                {/* 筛选和搜索 */}
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <div className="flex gap-2">
                      <Input
                        placeholder="搜索任务标题、发布者、创作者..."
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                      />
                      <Button onClick={handleSearch}>
                        <Search className="w-4 h-4 mr-1" />
                        搜索
                      </Button>
                    </div>
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <SelectValue placeholder="筛选状态" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部状态</SelectItem>
                      <SelectItem value="published">待接取</SelectItem>
                      <SelectItem value="in_progress">进行中</SelectItem>
                      <SelectItem value="submitted">待验收</SelectItem>
                      <SelectItem value="completed">已完成</SelectItem>
                      <SelectItem value="cancelled">已取消</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* 任务列表 */}
                {loading ? (
                  <div className="text-center py-8">
                    <div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  </div>
                ) : tasks.length > 0 ? (
                  <div className="space-y-3">
                    {tasks.map((task) => (
                      <div
                        key={task.id}
                        className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-2">
                            {/* 标题和状态 */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-medium">{task.title}</h3>
                              <Badge variant={getStatusBadgeVariant(task.status)}>
                                {getStatusText(task.status)}
                              </Badge>
                              {task.payment_status && (
                                <Badge variant="outline">
                                  {getPaymentStatusText(task.payment_status)}
                                </Badge>
                              )}
                              {task.is_abnormal && (
                                <Badge variant="destructive">
                                  <AlertTriangle className="w-3 h-3 mr-1" />
                                  异常
                                </Badge>
                              )}
                            </div>

                            {/* 任务信息 */}
                            <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                              <span>预算: ¥{task.budget}</span>
                              <span>发布者: {task.publisher_name || task.publisher_phone}</span>
                              {task.creator_name && (
                                <span>创作者: {task.creator_name || task.creator_phone}</span>
                              )}
                              <span>申请: {task.applicants_count}人</span>
                              <span>
                                发布于{' '}
                                {String(formatDistanceToNow(new Date(task.created_at), {
                                  addSuffix: true,
                                  locale: zhCN,
                                }))}
                              </span>
                            </div>

                            {/* 描述 */}
                            {task.description && (
                              <p className="text-sm text-muted-foreground line-clamp-2">
                                {task.description}
                              </p>
                            )}
                          </div>

                          {/* 操作按钮 */}
                          <div className="flex gap-2 flex-shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => navigate(`/tasks/${task.id}`)}
                            >
                              <Eye className="w-4 h-4 mr-1" />
                              查看
                            </Button>
                            {task.status !== 'completed' && task.status !== 'cancelled' && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 border-red-600 hover:bg-red-50"
                                onClick={() => {
                                  setSelectedTask(task);
                                  setShowCancelDialog(true);
                                }}
                              >
                                <Ban className="w-4 h-4 mr-1" />
                                取消
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Briefcase className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">暂无任务数据</p>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="abnormal" className="mt-6">
                {loading ? (
                  <div className="text-center py-8">
                    <div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  </div>
                ) : abnormalTasks.length > 0 ? (
                  <div className="space-y-3">
                    {abnormalTasks.map((task) => (
                      <div
                        key={task.id}
                        className="border border-red-200 rounded-lg p-4 bg-red-50/50"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-medium">{task.title}</h3>
                              <Badge variant="destructive">
                                <AlertTriangle className="w-3 h-3 mr-1" />
                                {task.abnormal_reason}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                              <span>发布者: {task.publisher_name}</span>
                              {task.creator_name && <span>创作者: {task.creator_name}</span>}
                              <span>
                                发布于{' '}
                                {String(formatDistanceToNow(new Date(task.created_at), {
                                  addSuffix: true,
                                  locale: zhCN,
                                }))}
                              </span>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => navigate(`/tasks/${task.id}`)}
                          >
                            <Eye className="w-4 h-4 mr-1" />
                            查看
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
                    <p className="text-muted-foreground">暂无异常任务</p>
                    <p className="text-sm text-muted-foreground mt-2">所有任务运行正常</p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* 强制取消任务对话框 */}
      <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>强制取消任务</DialogTitle>
            <DialogDescription>
              此操作将强制取消任务并退款给发布者，请谨慎操作
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {selectedTask && (
              <div className="p-4 bg-muted rounded-lg">
                <div className="font-medium">{selectedTask.title}</div>
                <div className="text-sm text-muted-foreground mt-1">
                  预算: ¥{selectedTask.budget} | 状态: {getStatusText(selectedTask.status)}
                </div>
              </div>
            )}

            <div>
              <Label>取消原因 *</Label>
              <Textarea
                placeholder="请输入取消原因..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={4}
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCancelDialog(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleForceCancelTask}
              disabled={submitting || !cancelReason.trim()}
            >
              {submitting ? '处理中...' : '确认取消'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
