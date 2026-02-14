/**
 * 纠纷仲裁中心 - 列表页
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { getDisputesList } from '@/db/admin';
import type { Dispute } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, Clock, DollarSign, User, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

export default function AdminDisputesPage() {
  const navigate = useNavigate();
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  useEffect(() => {
    loadDisputes();
  }, [statusFilter, priorityFilter]);

  const loadDisputes = async () => {
    try {
      setLoading(true);
      const data = await getDisputesList({
        status: statusFilter === 'all' ? undefined : statusFilter,
        priority: priorityFilter === 'all' ? undefined : priorityFilter,
        limit: 50,
        offset: 0,
      });
      setDisputes(data);
    } catch (error) {
      console.error('加载纠纷列表失败:', error);
      toast.error('加载纠纷列表失败');
    } finally {
      setLoading(false);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'destructive';
      case 'high':
        return 'default';
      case 'normal':
        return 'secondary';
      case 'low':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  const getPriorityText = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return '紧急';
      case 'high':
        return '高';
      case 'normal':
        return '普通';
      case 'low':
        return '低';
      default:
        return priority;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'destructive';
      case 'in_communication':
        return 'default';
      case 'awaiting_decision':
        return 'default';
      case 'resolved':
        return 'secondary';
      case 'closed':
        return 'outline';
      case 'cancelled':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return '待受理';
      case 'in_communication':
        return '沟通中';
      case 'awaiting_decision':
        return '待裁决';
      case 'resolved':
        return '已处理';
      case 'closed':
        return '已关闭';
      case 'cancelled':
        return '已撤销';
      default:
        return status;
    }
  };

  const getDisputeTypeText = (type: string) => {
    switch (type) {
      case 'quality_issue':
        return '质量问题';
      case 'delivery_delay':
        return '交付延迟';
      case 'requirement_mismatch':
        return '需求不匹配';
      case 'communication_issue':
        return '沟通问题';
      case 'other':
        return '其他';
      default:
        return type;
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
          <h1 className="text-3xl font-bold">纠纷仲裁中心</h1>
          <p className="text-muted-foreground mt-2">处理平台纠纷，维护公平交易</p>
        </div>

        {/* 筛选器 */}
        <Card>
          <CardHeader>
            <CardTitle>筛选条件</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium mb-2 block">状态</label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择状态" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value="pending">待受理</SelectItem>
                    <SelectItem value="in_communication">沟通中</SelectItem>
                    <SelectItem value="awaiting_decision">待裁决</SelectItem>
                    <SelectItem value="resolved">已处理</SelectItem>
                    <SelectItem value="closed">已关闭</SelectItem>
                    <SelectItem value="cancelled">已撤销</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium mb-2 block">优先级</label>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择优先级" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部优先级</SelectItem>
                    <SelectItem value="urgent">紧急</SelectItem>
                    <SelectItem value="high">高</SelectItem>
                    <SelectItem value="normal">普通</SelectItem>
                    <SelectItem value="low">低</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 统计卡片 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">待处理</p>
                  <p className="text-2xl font-bold text-destructive">
                    {disputes.filter((d) => d.status === 'pending').length}
                  </p>
                </div>
                <AlertCircle className="w-8 h-8 text-destructive" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">沟通中</p>
                  <p className="text-2xl font-bold">
                    {disputes.filter((d) => d.status === 'in_communication').length}
                  </p>
                </div>
                <Clock className="w-8 h-8 text-primary" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">待裁决</p>
                  <p className="text-2xl font-bold">
                    {disputes.filter((d) => d.status === 'awaiting_decision').length}
                  </p>
                </div>
                <User className="w-8 h-8 text-primary" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总纠纷数</p>
                  <p className="text-2xl font-bold">{disputes.length}</p>
                </div>
                <DollarSign className="w-8 h-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 纠纷列表 */}
        <Card>
          <CardHeader>
            <CardTitle>纠纷列表</CardTitle>
            <CardDescription>按优先级和创建时间排序</CardDescription>
          </CardHeader>
          <CardContent>
            {disputes.length > 0 ? (
              <div className="space-y-4">
                {disputes.map((dispute) => (
                  <div
                    key={dispute.id}
                    className="border rounded-lg p-4 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => navigate(`/admin/disputes/${dispute.id}`)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        {/* 标题和优先级 */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={getPriorityColor(dispute.priority)}>
                            {getPriorityText(dispute.priority)}
                          </Badge>
                          <Badge variant={getStatusColor(dispute.status)}>
                            {getStatusText(dispute.status)}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {getDisputeTypeText(dispute.dispute_type)}
                          </span>
                        </div>

                        {/* 任务标题 */}
                        <h3 className="font-medium">{dispute.task_title || '未知任务'}</h3>

                        {/* 纠纷信息 */}
                        <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                          <span>发布者: {dispute.publisher_name || '未知'}</span>
                          <span>创作者: {dispute.creator_name || '未知'}</span>
                          <span className="font-medium text-foreground">
                            金额: ¥{dispute.amount}
                          </span>
                          <span>
                            {formatDistanceToNow(new Date(dispute.created_at), {
                              addSuffix: true,
                              locale: zhCN,
                            })}
                          </span>
                        </div>

                        {/* 分配信息 */}
                        {dispute.assigned_to_name && (
                          <div className="text-sm text-muted-foreground">
                            处理人: {dispute.assigned_to_name}
                          </div>
                        )}
                      </div>

                      {/* 查看按钮 */}
                      <Button variant="ghost" size="icon">
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">暂无纠纷数据</p>
                <p className="text-sm text-muted-foreground mt-2">
                  当前筛选条件下没有找到纠纷记录
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
