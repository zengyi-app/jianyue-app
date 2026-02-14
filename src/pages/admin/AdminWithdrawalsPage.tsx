/**
 * 提现审核管理页面
 */
import { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import {
  getWithdrawalRequests,
  getWithdrawalStats,
  approveWithdrawal,
  rejectWithdrawal,
} from '@/db/admin';
import type { WithdrawalRequest, WithdrawalStats } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Wallet,
  Clock,
  CheckCircle,
  XCircle,
  DollarSign,
  Eye,
  Check,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

export default function AdminWithdrawalsPage() {
  const [activeTab, setActiveTab] = useState<'pending' | 'all'>('pending');
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [stats, setStats] = useState<WithdrawalStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 筛选条件
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  // 审核对话框
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<WithdrawalRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, [activeTab, statusFilter]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      const status = activeTab === 'pending' ? 'pending' : (statusFilter === 'all' ? undefined : statusFilter);
      
      const [withdrawalsData, statsData] = await Promise.all([
        getWithdrawalRequests({ status, limit: 50 }),
        getWithdrawalStats(),
      ]);
      
      setWithdrawals(withdrawalsData);
      setStats(statsData);
    } catch (error) {
      console.error('加载提现数据失败:', error);
      toast.error('加载提现数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedWithdrawal) return;

    try {
      setSubmitting(true);
      await approveWithdrawal(selectedWithdrawal.id);
      toast.success('提现申请已通过');
      setShowApproveDialog(false);
      setSelectedWithdrawal(null);
      loadData();
    } catch (error) {
      console.error('审核失败:', error);
      toast.error('审核失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedWithdrawal || !rejectionReason.trim()) {
      toast.error('请填写拒绝原因');
      return;
    }

    try {
      setSubmitting(true);
      await rejectWithdrawal(selectedWithdrawal.id, rejectionReason);
      toast.success('提现申请已拒绝');
      setShowRejectDialog(false);
      setSelectedWithdrawal(null);
      setRejectionReason('');
      loadData();
    } catch (error) {
      console.error('拒绝失败:', error);
      toast.error('拒绝失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      pending: '待审核',
      processing: '处理中',
      completed: '已完成',
      failed: '已拒绝',
      cancelled: '已取消',
    };
    return statusMap[status] || status;
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'completed':
        return 'default';
      case 'failed':
      case 'cancelled':
        return 'destructive';
      case 'processing':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getWithdrawalMethodText = (method: string) => {
    const methodMap: Record<string, string> = {
      bank_card: '银行卡',
      alipay: '支付宝',
      wechat: '微信',
    };
    return methodMap[method] || method;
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
          <h1 className="text-3xl font-bold">提现审核</h1>
          <p className="text-muted-foreground mt-2">审核用户提现申请，管理提现流程</p>
        </div>

        {/* 统计卡片 */}
        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">待审核</p>
                    <p className="text-2xl font-bold">{stats.pending_count}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      ¥{stats.pending_amount.toFixed(2)}
                    </p>
                  </div>
                  <Clock className="w-8 h-8 text-orange-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">今日完成</p>
                    <p className="text-2xl font-bold">{stats.today_completed_count}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      ¥{stats.today_completed_amount.toFixed(2)}
                    </p>
                  </div>
                  <CheckCircle className="w-8 h-8 text-green-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">累计完成</p>
                    <p className="text-2xl font-bold">{stats.total_completed_count}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      ¥{stats.total_completed_amount.toFixed(2)}
                    </p>
                  </div>
                  <DollarSign className="w-8 h-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">总提现金额</p>
                    <p className="text-2xl font-bold">
                      ¥{stats.total_completed_amount.toFixed(2)}
                    </p>
                  </div>
                  <Wallet className="w-8 h-8 text-primary" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* 提现列表 */}
        <Card>
          <CardHeader>
            <CardTitle>提现列表</CardTitle>
            <CardDescription>查看和审核用户提现申请</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
              <div className="flex items-center justify-between mb-6">
                <TabsList className="grid w-full max-w-md grid-cols-2">
                  <TabsTrigger value="pending">
                    待审核
                    {stats && stats.pending_count > 0 && (
                      <Badge variant="destructive" className="ml-2">
                        {stats.pending_count}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="all">全部记录</TabsTrigger>
                </TabsList>

                {activeTab === 'all' && (
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder="筛选状态" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部状态</SelectItem>
                      <SelectItem value="pending">待审核</SelectItem>
                      <SelectItem value="processing">处理中</SelectItem>
                      <SelectItem value="completed">已完成</SelectItem>
                      <SelectItem value="failed">已拒绝</SelectItem>
                      <SelectItem value="cancelled">已取消</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              <TabsContent value="pending" className="mt-0">
                {loading ? (
                  <div className="text-center py-8">
                    <div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  </div>
                ) : withdrawals.length > 0 ? (
                  <div className="space-y-3">
                    {withdrawals.map((withdrawal) => (
                      <div
                        key={withdrawal.id}
                        className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-2">
                            {/* 用户信息和金额 */}
                            <div className="flex items-center gap-3 flex-wrap">
                              <h3 className="font-medium">
                                {withdrawal.user_name || withdrawal.user_phone}
                              </h3>
                              <Badge variant="outline">{withdrawal.order_no}</Badge>
                              <span className="text-2xl font-bold text-primary">
                                ¥{withdrawal.amount.toFixed(2)}
                              </span>
                            </div>

                            {/* 提现信息 */}
                            <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                              <span>
                                提现方式: {getWithdrawalMethodText(withdrawal.withdrawal_method)}
                              </span>
                              <span>
                                账户名: {withdrawal.withdrawal_account.account_name}
                              </span>
                              <span>
                                账号: {withdrawal.withdrawal_account.account_number}
                              </span>
                              {withdrawal.withdrawal_account.bank_name && (
                                <span>银行: {withdrawal.withdrawal_account.bank_name}</span>
                              )}
                            </div>

                            {/* 时间 */}
                            <div className="text-sm text-muted-foreground">
                              申请于{' '}
                              {String(formatDistanceToNow(new Date(withdrawal.created_at), {
                                addSuffix: true,
                                locale: zhCN,
                              }))}
                            </div>
                          </div>

                          {/* 操作按钮 */}
                          {withdrawal.status === 'pending' && (
                            <div className="flex gap-2 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => {
                                  setSelectedWithdrawal(withdrawal);
                                  setShowApproveDialog(true);
                                }}
                              >
                                <Check className="w-4 h-4 mr-1" />
                                通过
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 border-red-600 hover:bg-red-50"
                                onClick={() => {
                                  setSelectedWithdrawal(withdrawal);
                                  setShowRejectDialog(true);
                                }}
                              >
                                <X className="w-4 h-4 mr-1" />
                                拒绝
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
                    <p className="text-muted-foreground">暂无待审核的提现申请</p>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="all" className="mt-0">
                {loading ? (
                  <div className="text-center py-8">
                    <div className="w-6 h-6 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  </div>
                ) : withdrawals.length > 0 ? (
                  <div className="space-y-3">
                    {withdrawals.map((withdrawal) => (
                      <div
                        key={withdrawal.id}
                        className="border rounded-lg p-4 hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-2">
                            {/* 用户信息和状态 */}
                            <div className="flex items-center gap-3 flex-wrap">
                              <h3 className="font-medium">
                                {withdrawal.user_name || withdrawal.user_phone}
                              </h3>
                              <Badge variant={getStatusBadgeVariant(withdrawal.status)}>
                                {getStatusText(withdrawal.status)}
                              </Badge>
                              <Badge variant="outline">{withdrawal.order_no}</Badge>
                              <span className="text-xl font-bold">
                                ¥{withdrawal.amount.toFixed(2)}
                              </span>
                            </div>

                            {/* 提现信息 */}
                            <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                              <span>
                                提现方式: {getWithdrawalMethodText(withdrawal.withdrawal_method)}
                              </span>
                              <span>
                                账户名: {withdrawal.withdrawal_account.account_name}
                              </span>
                              <span>
                                账号: {withdrawal.withdrawal_account.account_number}
                              </span>
                            </div>

                            {/* 拒绝原因 */}
                            {withdrawal.rejection_reason && (
                              <div className="text-sm text-red-600">
                                拒绝原因: {withdrawal.rejection_reason}
                              </div>
                            )}

                            {/* 时间 */}
                            <div className="text-sm text-muted-foreground">
                              申请于{' '}
                              {String(formatDistanceToNow(new Date(withdrawal.created_at), {
                                addSuffix: true,
                                locale: zhCN,
                              }))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Wallet className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">暂无提现记录</p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* 审核通过对话框 */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>审核通过提现申请</DialogTitle>
            <DialogDescription>
              确认通过该提现申请？资金将发放至用户账户
            </DialogDescription>
          </DialogHeader>

          {selectedWithdrawal && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-muted rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">用户</span>
                  <span className="font-medium">
                    {selectedWithdrawal.user_name || selectedWithdrawal.user_phone}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">提现金额</span>
                  <span className="text-xl font-bold text-primary">
                    ¥{selectedWithdrawal.amount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">提现方式</span>
                  <span>{getWithdrawalMethodText(selectedWithdrawal.withdrawal_method)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">账户名</span>
                  <span>{selectedWithdrawal.withdrawal_account.account_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">账号</span>
                  <span>{selectedWithdrawal.withdrawal_account.account_number}</span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowApproveDialog(false)}>
              取消
            </Button>
            <Button onClick={handleApprove} disabled={submitting}>
              {submitting ? '处理中...' : '确认通过'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 拒绝对话框 */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>拒绝提现申请</DialogTitle>
            <DialogDescription>
              请填写拒绝原因，资金将退回用户账户
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {selectedWithdrawal && (
              <div className="p-4 bg-muted rounded-lg">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">用户</span>
                  <span className="font-medium">
                    {selectedWithdrawal.user_name || selectedWithdrawal.user_phone}
                  </span>
                </div>
                <div className="flex justify-between mt-2">
                  <span className="text-sm text-muted-foreground">提现金额</span>
                  <span className="text-xl font-bold">
                    ¥{selectedWithdrawal.amount.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            <div>
              <Label>拒绝原因 *</Label>
              <Textarea
                placeholder="请输入拒绝原因..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={4}
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRejectDialog(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={submitting || !rejectionReason.trim()}
            >
              {submitting ? '处理中...' : '确认拒绝'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
