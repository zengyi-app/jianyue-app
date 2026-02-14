/**
 * 提现申请页面
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  getUserWithdrawalAccounts,
  getWithdrawalConfig,
  createWithdrawal,
} from '@/db/wallet';
import { getUserFinancialStats } from '@/db/payment';
import type { WithdrawalAccount, WithdrawalConfig } from '@/db/wallet';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ArrowLeft, CreditCard, AlertCircle, Plus } from 'lucide-react';
import { toast } from 'sonner';

export default function WithdrawPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<WithdrawalAccount[]>([]);
  const [config, setConfig] = useState<WithdrawalConfig | null>(null);
  const [availableBalance, setAvailableBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  
  // 表单状态
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    if (!user) return;

    try {
      setLoading(true);
      const [accountsData, configData, statsData] = await Promise.all([
        getUserWithdrawalAccounts(user.id),
        getWithdrawalConfig(),
        getUserFinancialStats(user.id),
      ]);
      
      setAccounts(accountsData);
      setConfig(configData);
      // 计算可用余额 = 余额 - 冻结金额
      setAvailableBalance(statsData.balance - statsData.frozenAmount);

      // 自动选择默认账户
      const defaultAccount = accountsData.find((a) => a.is_default);
      if (defaultAccount) {
        setSelectedAccountId(defaultAccount.id);
      }
    } catch (error) {
      console.error('加载数据失败:', error);
      toast.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!user || !config) return;

    // 验证表单
    if (!selectedAccountId) {
      toast.error('请选择提现账户');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error('请输入有效的提现金额');
      return;
    }

    if (amountNum < config.min_amount) {
      toast.error(`提现金额不能低于¥${config.min_amount}`);
      return;
    }

    if (amountNum > config.max_amount) {
      toast.error(`提现金额不能超过¥${config.max_amount}`);
      return;
    }

    if (amountNum > availableBalance) {
      toast.error('余额不足');
      return;
    }

    try {
      setSubmitting(true);
      await createWithdrawal({
        userId: user.id,
        accountId: selectedAccountId,
        amount: amountNum,
      });
      toast.success('提现申请已提交，请等待审核');
      navigate('/wallet');
    } catch (error: any) {
      console.error('提现申请失败:', error);
      toast.error(error.message || '提现申请失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAmount = (value: number) => {
    setAmount(value.toString());
  };

  const handleAllAmount = () => {
    if (config && availableBalance > config.max_amount) {
      setAmount(config.max_amount.toString());
      toast.info(`单笔提现最高¥${config.max_amount}`);
    } else {
      setAmount(availableBalance.toString());
    }
  };

  const getAccountTypeText = (type: string) => {
    const typeMap: Record<string, string> = {
      bank_card: '银行卡',
      alipay: '支付宝',
      wechat: '微信',
    };
    return typeMap[type] || type;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-4">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground">加载中...</p>
          </div>
        </div>
      </div>
    );
  }

  // 如果没有提现账户，引导用户添加
  if (accounts.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container max-w-4xl mx-auto p-4 space-y-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">提现</h1>
            </div>
          </div>

          <Card>
            <CardContent className="py-12">
              <div className="text-center space-y-4">
                <CreditCard className="w-12 h-12 text-muted-foreground mx-auto" />
                <div>
                  <p className="text-muted-foreground">暂无提现账户</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    请先添加提现账户，以便进行提现操作
                  </p>
                </div>
                <Button onClick={() => navigate('/wallet/accounts')}>
                  <Plus className="w-4 h-4 mr-2" />
                  添加提现账户
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto p-4 space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">提现</h1>
            <p className="text-sm text-muted-foreground mt-1">申请提现到您的账户</p>
          </div>
        </div>

        {/* 可用余额 */}
        <Card>
          <CardContent className="pt-6">
            <div className="text-center space-y-2">
              <p className="text-sm text-muted-foreground">可用余额</p>
              <p className="text-4xl font-bold text-primary">¥{availableBalance.toFixed(2)}</p>
            </div>
          </CardContent>
        </Card>

        {/* 提现金额 */}
        <Card>
          <CardHeader>
            <CardTitle>提现金额</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>输入金额</Label>
              <div className="relative mt-2">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  ¥
                </span>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="pl-8 text-lg"
                  step="0.01"
                  min="0"
                />
              </div>
            </div>

            {/* 快捷金额 */}
            <div className="flex gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleQuickAmount(100)}
              >
                ¥100
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleQuickAmount(500)}
              >
                ¥500
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleQuickAmount(1000)}
              >
                ¥1000
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAllAmount}
              >
                全部
              </Button>
            </div>

            {/* 提现限额提示 */}
            {config && (
              <div className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
                <p>提现限额：</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>单笔最低：¥{config.min_amount}</li>
                  <li>单笔最高：¥{config.max_amount}</li>
                  <li>每日限额：¥{config.daily_limit}</li>
                </ul>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 提现账户 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>提现账户</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/wallet/accounts')}
              >
                管理账户
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {accounts.map((account) => (
              <div
                key={account.id}
                className={`border rounded-lg p-4 cursor-pointer transition-colors ${
                  selectedAccountId === account.id
                    ? 'border-primary bg-primary/5'
                    : 'hover:bg-muted/50'
                }`}
                onClick={() => setSelectedAccountId(account.id)}
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                    <CreditCard className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-medium">{account.account_name}</h3>
                      <Badge variant="outline" className="text-xs">
                        {getAccountTypeText(account.account_type)}
                      </Badge>
                      {account.is_default && (
                        <Badge variant="default" className="text-xs">
                          默认
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {account.account_number}
                    </p>
                    {account.bank_name && (
                      <p className="text-sm text-muted-foreground">
                        {account.bank_name}
                      </p>
                    )}
                  </div>
                  {selectedAccountId === account.id && (
                    <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center flex-shrink-0">
                      <div className="w-2 h-2 bg-white rounded-full" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 提现说明 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              提现说明
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm text-muted-foreground space-y-2">
              <li>• 提现申请提交后需要人工审核，请耐心等待</li>
              <li>• 审核通过后，资金将在1-3个工作日内到账</li>
              <li>• 请确保提现账户信息准确无误，否则可能导致提现失败</li>
              <li>• 当前平台不收取提现手续费</li>
              <li>• 如有疑问，请联系客服</li>
            </ul>
          </CardContent>
        </Card>

        {/* 提交按钮 */}
        <Button
          className="w-full"
          size="lg"
          onClick={handleSubmit}
          disabled={submitting || !selectedAccountId || !amount}
        >
          {submitting ? '提交中...' : '确认提现'}
        </Button>
      </div>
    </div>
  );
}
