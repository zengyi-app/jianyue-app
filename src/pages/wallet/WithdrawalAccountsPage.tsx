/**
 * 提现账户管理页面
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  getUserWithdrawalAccounts,
  addWithdrawalAccount,
  deleteWithdrawalAccount,
  setDefaultWithdrawalAccount,
} from '@/db/wallet';
import type { WithdrawalAccount } from '@/db/wallet';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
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
import { ArrowLeft, Plus, CreditCard, Trash2, Check } from 'lucide-react';
import { toast } from 'sonner';

export default function WithdrawalAccountsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<WithdrawalAccount[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 添加账户对话框
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [accountType, setAccountType] = useState<'bank_card' | 'alipay' | 'wechat'>('bank_card');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      loadAccounts();
    }
  }, [user]);

  const loadAccounts = async () => {
    if (!user) return;

    try {
      setLoading(true);
      const data = await getUserWithdrawalAccounts(user.id);
      setAccounts(data);
    } catch (error) {
      console.error('加载提现账户失败:', error);
      toast.error('加载提现账户失败');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAccount = async () => {
    if (!user) return;

    // 验证表单
    if (!accountName.trim()) {
      toast.error('请输入账户名');
      return;
    }
    if (!accountNumber.trim()) {
      toast.error('请输入账号');
      return;
    }
    if (accountType === 'bank_card' && !bankName.trim()) {
      toast.error('请输入银行名称');
      return;
    }

    try {
      setSubmitting(true);
      await addWithdrawalAccount({
        userId: user.id,
        accountType,
        accountName,
        accountNumber,
        bankName: accountType === 'bank_card' ? bankName : undefined,
        bankBranch: accountType === 'bank_card' ? bankBranch : undefined,
      });
      toast.success('添加成功');
      setShowAddDialog(false);
      resetForm();
      loadAccounts();
    } catch (error: any) {
      console.error('添加账户失败:', error);
      toast.error(error.message || '添加账户失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!user) return;
    if (!confirm('确定要删除该提现账户吗？')) return;

    try {
      await deleteWithdrawalAccount(user.id, accountId);
      toast.success('删除成功');
      loadAccounts();
    } catch (error: any) {
      console.error('删除账户失败:', error);
      toast.error(error.message || '删除账户失败');
    }
  };

  const handleSetDefault = async (accountId: string) => {
    if (!user) return;

    try {
      await setDefaultWithdrawalAccount(user.id, accountId);
      toast.success('设置成功');
      loadAccounts();
    } catch (error: any) {
      console.error('设置默认账户失败:', error);
      toast.error(error.message || '设置默认账户失败');
    }
  };

  const resetForm = () => {
    setAccountType('bank_card');
    setAccountName('');
    setAccountNumber('');
    setBankName('');
    setBankBranch('');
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

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto p-4 space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">提现账户管理</h1>
            <p className="text-sm text-muted-foreground mt-1">管理您的提现账户</p>
          </div>
        </div>

        {/* 添加账户按钮 */}
        <Button onClick={() => setShowAddDialog(true)} className="w-full sm:w-auto">
          <Plus className="w-4 h-4 mr-2" />
          添加提现账户
        </Button>

        {/* 账户列表 */}
        {accounts.length > 0 ? (
          <div className="space-y-4">
            {accounts.map((account) => (
              <Card key={account.id}>
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 flex-1">
                      <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                        <CreditCard className="w-6 h-6 text-primary" />
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-medium">{account.account_name}</h3>
                          <Badge variant="outline">{getAccountTypeText(account.account_type)}</Badge>
                          {account.is_default && (
                            <Badge variant="default">默认</Badge>
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p>账号: {account.account_number}</p>
                          {account.bank_name && <p>银行: {account.bank_name}</p>}
                          {account.bank_branch && <p>开户行: {account.bank_branch}</p>}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 flex-shrink-0">
                      {!account.is_default && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSetDefault(account.id)}
                        >
                          <Check className="w-4 h-4 mr-1" />
                          设为默认
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600 border-red-600 hover:bg-red-50"
                        onClick={() => handleDeleteAccount(account.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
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
                <Button onClick={() => setShowAddDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  添加提现账户
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* 添加账户对话框 */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>添加提现账户</DialogTitle>
            <DialogDescription>请填写您的提现账户信息</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* 账户类型 */}
            <div>
              <Label>账户类型 *</Label>
              <Select value={accountType} onValueChange={(v: any) => setAccountType(v)}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_card">银行卡</SelectItem>
                  <SelectItem value="alipay">支付宝</SelectItem>
                  <SelectItem value="wechat">微信</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 账户名 */}
            <div>
              <Label>账户名 *</Label>
              <Input
                placeholder="请输入账户名（真实姓名）"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="mt-2"
              />
            </div>

            {/* 账号 */}
            <div>
              <Label>
                {accountType === 'bank_card' ? '银行卡号' : accountType === 'alipay' ? '支付宝账号' : '微信账号'} *
              </Label>
              <Input
                placeholder={`请输入${accountType === 'bank_card' ? '银行卡号' : accountType === 'alipay' ? '支付宝账号' : '微信账号'}`}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="mt-2"
              />
            </div>

            {/* 银行信息（仅银行卡） */}
            {accountType === 'bank_card' && (
              <>
                <div>
                  <Label>银行名称 *</Label>
                  <Input
                    placeholder="例如：中国工商银行"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label>开户行支行（选填）</Label>
                  <Input
                    placeholder="例如：北京朝阳支行"
                    value={bankBranch}
                    onChange={(e) => setBankBranch(e.target.value)}
                    className="mt-2"
                  />
                </div>
              </>
            )}

            <div className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
              <p>⚠️ 提示：</p>
              <ul className="list-disc list-inside mt-2 space-y-1">
                <li>请确保账户信息准确无误</li>
                <li>账户名必须与实名认证信息一致</li>
                <li>添加后账号将脱敏显示</li>
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              取消
            </Button>
            <Button onClick={handleAddAccount} disabled={submitting}>
              {submitting ? '添加中...' : '确认添加'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
