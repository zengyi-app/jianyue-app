import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown, 
  Lock, 
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Clock
} from 'lucide-react';
import { getUserAccount, getUserPaymentOrdersWithUsers, virtualRecharge, getUserFinancialStats } from '@/db/payment';
import type { VirtualAccount, PaymentOrderWithUsers } from '@/types/types';
import { toast } from 'sonner';
import { formatUserDisplayName } from '@/utils/format';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function WalletPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [account, setAccount] = useState<VirtualAccount | null>(null);
  const [orders, setOrders] = useState<PaymentOrderWithUsers[]>([]);
  const [loading, setLoading] = useState(true);
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [rechargeDialogOpen, setRechargeDialogOpen] = useState(false);
  const [recharging, setRecharging] = useState(false);
  const [financialStats, setFinancialStats] = useState<{
    balance: number;
    frozenAmount: number;
    totalRecharge: number;
    actualExpense: number;
    totalRefund: number;
    totalEarnings: number;
    totalWithdrawal: number;
    totalCommission: number;
  } | null>(null);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    if (!user) return;

    setLoading(true);
    try {
      const [accountData, ordersData, statsData] = await Promise.all([
        getUserAccount(user.id),
        getUserPaymentOrdersWithUsers(user.id, 50, 0),
        getUserFinancialStats(user.id)
      ]);
      setAccount(accountData);
      setOrders(ordersData);
      setFinancialStats(statsData);
    } catch (error) {
      console.error('加载钱包数据失败:', error);
      toast.error('加载钱包数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleRecharge = async () => {
    if (!user) return;

    const amount = parseFloat(rechargeAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('请输入有效的充值金额');
      return;
    }

    if (amount > 10000) {
      toast.error('单次充值金额不能超过10000元');
      return;
    }

    setRecharging(true);
    try {
      await virtualRecharge(user.id, amount);
      toast.success(`充值成功！已充值 ¥${amount}`);
      setRechargeDialogOpen(false);
      setRechargeAmount('');
      loadData(); // 重新加载数据
    } catch (error: any) {
      console.error('充值失败:', error);
      toast.error(error.message || '充值失败');
    } finally {
      setRecharging(false);
    }
  };

  const getOrderTypeText = (type: string) => {
    const typeMap: Record<string, string> = {
      deposit: '任务担保',
      payment: '任务结算',
      refund: '退款',
      recharge: '充值',
      withdrawal: '提现'
    };
    return typeMap[type] || type;
  };

  const getOrderTypeColor = (type: string) => {
    const colorMap: Record<string, string> = {
      deposit: 'bg-orange-500 hover:bg-orange-600 text-white',
      payment: 'bg-green-500 hover:bg-green-600 text-white',
      refund: 'bg-blue-500 hover:bg-blue-600 text-white',
      recharge: 'bg-purple-500 hover:bg-purple-600 text-white',
      withdrawal: 'bg-red-500 hover:bg-red-600 text-white'
    };
    return colorMap[type] || 'bg-gray-500 hover:bg-gray-600 text-white';
  };

  const getOrderStatusText = (status: string) => {
    const statusMap: Record<string, string> = {
      pending: '待审核',
      approved: '审核通过',
      processing: '打款中',
      completed: '已完成',
      cancelled: '已取消',
      refunded: '已退款',
      failed: '已拒绝'
    };
    return statusMap[status] || status;
  };

  // 获取交易类型标签和角色标识
  const getTransactionLabel = (order: PaymentOrderWithUsers) => {
    if (!user) return { label: '未知', role: '', color: 'bg-gray-500 hover:bg-gray-600 text-white' };

    const isPublisher = order.payer_id === user.id;
    const isCreator = order.payee_id === user.id;

    switch (order.order_type) {
      case 'recharge':
        return { label: '虚拟充值', role: '', color: 'bg-purple-500 hover:bg-purple-600 text-white' };
      
      case 'deposit':
        return { 
          label: '任务支出', 
          role: '发布者', 
          color: 'bg-orange-500 hover:bg-orange-600 text-white',
          isIncome: false
        };
      
      case 'payment':
        return { 
          label: '任务收入', 
          role: '创作者', 
          color: 'bg-green-500 hover:bg-green-600 text-white',
          isIncome: true
        };
      
      case 'refund':
        return { 
          label: '退款到账', 
          role: '发布者', 
          color: 'bg-blue-500 hover:bg-blue-600 text-white',
          isIncome: true
        };
      
      case 'withdrawal':
        return { 
          label: '提现', 
          role: '', 
          color: 'bg-red-500 hover:bg-red-600 text-white',
          isIncome: false
        };
      
      default:
        return { label: order.order_type, role: '', color: 'bg-gray-500 hover:bg-gray-600 text-white' };
    }
  };

  // 获取交易详情描述
  const getTransactionDetail = (order: PaymentOrderWithUsers) => {
    if (!user) return '';

    switch (order.order_type) {
      case 'recharge':
        return order.notes || '系统发放 | 内测初始资金';
      
      case 'deposit':
        return '任务发布支付 | 资金冻结中';
      
      case 'payment':
        const commission = order.commission > 0 ? ` | 扣除佣金¥${order.commission.toFixed(2)}` : '';
        return `完成任务结算${commission}`;
      
      case 'refund':
        return `任务取消 | 全额退款 | 原支付金额¥${order.amount.toFixed(2)}`;
      
      case 'withdrawal':
        // 获取提现账户信息
        const withdrawalAccount = order.withdrawal_account as any;
        const accountTypeMap: Record<string, string> = {
          bank_card: '银行卡',
          alipay: '支付宝',
          wechat: '微信'
        };
        const accountType = accountTypeMap[order.withdrawal_method || ''] || order.withdrawal_method;
        const accountNumber = withdrawalAccount?.account_number || '';
        const statusText = getOrderStatusText(order.status);
        
        let detail = `提现至${accountType}`;
        if (accountNumber) {
          detail += ` (${accountNumber})`;
        }
        detail += ` | ${statusText}`;
        
        // 如果被拒绝，显示原因
        if (order.status === 'failed' && order.rejection_reason) {
          detail += ` | 原因：${order.rejection_reason}`;
        }
        
        return detail;
      
      default:
        return order.notes || '';
    }
  };

  // 判断金额是收入还是支出
  const isIncomeTransaction = (order: PaymentOrderWithUsers) => {
    if (!user) return false;
    
    // 充值是收入
    if (order.order_type === 'recharge') return true;
    
    // 退款是收入
    if (order.order_type === 'refund') return true;
    
    // 任务结算收入（当前用户是收款方）
    if (order.order_type === 'payment' && order.payee_id === user.id) return true;
    
    // 任务支付是支出（当前用户是付款方）
    if (order.order_type === 'deposit' && order.payer_id === user.id) return false;
    
    // 提现是支出
    if (order.order_type === 'withdrawal') return false;
    
    return false;
  };

  // 判断订单是否应该显示给当前用户
  const shouldShowOrder = (order: PaymentOrderWithUsers) => {
    if (!user) return false;

    switch (order.order_type) {
      case 'recharge':
        // 充值：只显示当前用户的充值记录
        return order.payer_id === user.id;
      
      case 'deposit':
        // 任务支付：只显示当前用户作为发布者的支付记录
        return order.payer_id === user.id;
      
      case 'payment':
        // 任务结算：只显示当前用户作为创作者的收款记录
        return order.payee_id === user.id;
      
      case 'refund':
        // 退款：只显示当前用户作为发布者的退款记录
        return order.payer_id === user.id;
      
      case 'withdrawal':
        // 提现：只显示当前用户的提现记录
        return order.payer_id === user.id;
      
      default:
        return false;
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="p-4 space-y-4">
          <Skeleton className="h-48 w-full bg-gray-200 dark:bg-gray-800" />
          <Skeleton className="h-64 w-full bg-gray-200 dark:bg-gray-800" />
        </div>
      </MainLayout>
    );
  }

  if (!account) {
    return (
      <MainLayout>
        <div className="p-4">
          <Card>
            <CardContent className="py-12 text-center">
              <Wallet className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
              <p className="text-muted-foreground">加载账户信息失败</p>
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 账户余额卡片 */}
        <Card className="overflow-hidden">
          <CardHeader className="bg-gradient-to-br from-primary/5 to-primary/10">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-primary" />
                  我的钱包
                </CardTitle>
                <CardDescription>虚拟账户余额</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-2"
                  onClick={() => navigate('/wallet/withdraw')}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  提现
                </Button>
                <Dialog open={rechargeDialogOpen} onOpenChange={setRechargeDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-2">
                      <Plus className="w-4 h-4" />
                      充值
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>虚拟充值</DialogTitle>
                      <DialogDescription>
                        这是测试环境，充值的是虚拟货币，仅用于体验支付流程
                      </DialogDescription>
                    </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="amount">充值金额（元）</Label>
                      <Input
                        id="amount"
                        type="number"
                        placeholder="请输入充值金额"
                        value={rechargeAmount}
                        onChange={(e) => setRechargeAmount(e.target.value)}
                        min="0"
                        max="10000"
                        step="0.01"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[100, 500, 1000, 5000].map((amount) => (
                        <Button
                          key={amount}
                          variant="outline"
                          size="sm"
                          onClick={() => setRechargeAmount(amount.toString())}
                        >
                          ¥{amount}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setRechargeDialogOpen(false)}
                      disabled={recharging}
                    >
                      取消
                    </Button>
                    <Button onClick={handleRecharge} disabled={recharging}>
                      {recharging ? '充值中...' : '确认充值'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6 space-y-6">
            {/* 余额展示 */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Wallet className="w-4 h-4" />
                  可用余额
                </div>
                <div className="text-3xl font-bold text-primary">
                  ¥{account.balance.toFixed(2)}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="w-4 h-4" />
                  冻结金额
                </div>
                <div className="text-3xl font-bold text-orange-500">
                  ¥{account.frozen_amount.toFixed(2)}
                </div>
              </div>
            </div>

            {/* 统计信息 */}
            <div className="grid grid-cols-2 gap-4 pt-4 border-t">
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">累计充值</div>
                <div className="text-lg font-semibold">
                  ¥{financialStats?.totalRecharge.toFixed(2) || '0.00'}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">实际消费</div>
                <div className="text-lg font-semibold text-orange-600 dark:text-orange-400">
                  ¥{financialStats?.actualExpense.toFixed(2) || '0.00'}
                </div>
                <div className="text-xs text-muted-foreground">
                  已完成且未退款
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">累计退款</div>
                <div className="text-lg font-semibold text-blue-600 dark:text-blue-400">
                  ¥{financialStats?.totalRefund.toFixed(2) || '0.00'}
                </div>
                <div className="text-xs text-muted-foreground">
                  任务取消退回
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">累计收入</div>
                <div className="text-lg font-semibold text-green-600 dark:text-green-400">
                  ¥{financialStats?.totalEarnings.toFixed(2) || '0.00'}
                </div>
                <div className="text-xs text-muted-foreground">
                  创作者角色收入
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">累计提现</div>
                <div className="text-lg font-semibold text-purple-600 dark:text-purple-400">
                  ¥{financialStats?.totalWithdrawal.toFixed(2) || '0.00'}
                </div>
                <div className="text-xs text-muted-foreground">
                  提现至银行卡/支付宝
                </div>
              </div>
            </div>


          </CardContent>
        </Card>

        {/* 交易记录 */}
        <Card>
          <CardHeader>
            <CardTitle>交易记录</CardTitle>
            <CardDescription>最近50条交易记录</CardDescription>
          </CardHeader>
          <CardContent>
            {orders.filter(order => shouldShowOrder(order)).length === 0 ? (
              <div className="py-12 text-center">
                <Clock className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                <p className="text-muted-foreground">暂无交易记录</p>
              </div>
            ) : (
              <div className="space-y-3">
                {orders
                  .filter(order => shouldShowOrder(order))
                  .map((order) => {
                    const transactionLabel = getTransactionLabel(order);
                    const transactionDetail = getTransactionDetail(order);
                    const isIncome = isIncomeTransaction(order);

                    return (
                      <div
                        key={order.id}
                        className="p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                      >
                      {/* 交易类型标签 */}
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="default" className={transactionLabel.color}>
                          {transactionLabel.label}
                          {transactionLabel.role && ` | ${transactionLabel.role}`}
                        </Badge>
                        
                        {/* 提现状态标签 */}
                        {order.order_type === 'withdrawal' && (
                          <Badge 
                            variant="outline" 
                            className={
                              order.status === 'completed' 
                                ? 'border-green-500 text-green-600 dark:text-green-400'
                                : order.status === 'failed'
                                ? 'border-red-500 text-red-600 dark:text-red-400'
                                : order.status === 'cancelled'
                                ? 'border-gray-500 text-gray-600 dark:text-gray-400'
                                : 'border-yellow-500 text-yellow-600 dark:text-yellow-400'
                            }
                          >
                            {getOrderStatusText(order.status)}
                          </Badge>
                        )}
                        
                        <span className={`text-xl font-bold ${
                          isIncome 
                            ? 'text-green-600 dark:text-green-400' 
                            : 'text-orange-600 dark:text-orange-400'
                        }`}>
                          {isIncome ? '+' : '-'}¥{order.amount.toFixed(2)}
                        </span>
                      </div>

                      {/* 任务标题 */}
                      {order.task && (
                        <div className="text-sm font-medium mb-1">
                          任务：{order.task.title}
                        </div>
                      )}

                      {/* 提现订单号 */}
                      {order.order_type === 'withdrawal' && order.order_no && (
                        <div className="text-sm font-medium mb-1">
                          订单号：{order.order_no}
                        </div>
                      )}

                      {/* 交易详情 */}
                      <div className="text-sm text-muted-foreground mb-1">
                        详情：{transactionDetail}
                      </div>

                      {/* 实际到账金额（仅任务收入显示） */}
                      {order.order_type === 'payment' && order.actual_amount !== order.amount && (
                        <div className="text-sm text-muted-foreground">
                          实际到账：¥{order.actual_amount.toFixed(2)}
                        </div>
                      )}

                      {/* 时间戳 */}
                      <div className="text-xs text-muted-foreground mt-2">
                        {new Date(order.created_at).toLocaleString('zh-CN', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit'
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
