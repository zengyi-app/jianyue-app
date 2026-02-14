import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { yuanToFen, fenToYuan, subtractMoney, formatMoney } from '@/utils/money';

interface RechargeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentBalance: number; // 单位：元
  requiredAmount: number; // 单位：元
  onRechargeSuccess: () => void;
  onRecharge: (amount: number) => Promise<void>; // 单位：元
}

export default function RechargeDialog({
  open,
  onOpenChange,
  currentBalance,
  requiredAmount,
  onRechargeSuccess,
  onRecharge,
}: RechargeDialogProps) {
  // 转换为分进行计算，避免浮点数精度问题
  const currentBalanceFen = yuanToFen(currentBalance);
  const requiredAmountFen = yuanToFen(requiredAmount);
  const shortfallFen = Math.max(0, subtractMoney(requiredAmountFen, currentBalanceFen));
  const shortfall = parseFloat(fenToYuan(shortfallFen));
  
  // 建议充值金额：向上取整到10的倍数
  const suggestedAmount = Math.ceil(shortfall / 10) * 10;
  
  const [rechargeAmount, setRechargeAmount] = useState(suggestedAmount.toString());
  const [loading, setLoading] = useState(false);

  // 快捷充值金额选项
  const quickAmounts = [50, 100, 200, 500];

  const handleRecharge = async () => {
    const amount = parseFloat(rechargeAmount);
    
    if (!amount || amount <= 0) {
      toast.error('请输入有效的充值金额');
      return;
    }

    if (amount < 1) {
      toast.error('充值金额不能小于1元');
      return;
    }

    if (amount > 10000) {
      toast.error('单次充值金额不能超过10000元');
      return;
    }

    setLoading(true);
    try {
      await onRecharge(amount);
      toast.success(`充值成功！已充值 ¥${amount.toFixed(2)}`);
      onRechargeSuccess();
      onOpenChange(false);
    } catch (error: any) {
      console.error('充值失败:', error);
      toast.error(error.message || '充值失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            余额不足，请充值
          </DialogTitle>
          <DialogDescription>
            发布该任务需要支付 ¥{requiredAmount.toFixed(2)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* 余额提示 */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">当前余额：</span>
                  <span className="font-medium">¥{currentBalance.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">需要支付：</span>
                  <span className="font-medium">¥{requiredAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm border-t pt-1 mt-1">
                  <span className="text-muted-foreground">还需充值：</span>
                  <span className="font-bold text-destructive">¥{shortfall.toFixed(2)}</span>
                </div>
              </div>
            </AlertDescription>
          </Alert>

          {/* 充值金额输入 */}
          <div className="space-y-2">
            <Label htmlFor="recharge-amount">充值金额（元）</Label>
            <Input
              id="recharge-amount"
              type="number"
              min="1"
              max="10000"
              step="0.01"
              value={rechargeAmount}
              onChange={(e) => setRechargeAmount(e.target.value)}
              placeholder="请输入充值金额"
            />
          </div>

          {/* 快捷金额按钮 */}
          <div className="space-y-2">
            <Label>快捷充值</Label>
            <div className="grid grid-cols-4 gap-2">
              {quickAmounts.map((amount) => (
                <Button
                  key={amount}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRechargeAmount(amount.toString())}
                  className="w-full"
                >
                  ¥{amount}
                </Button>
              ))}
            </div>
          </div>

          {/* 温馨提示 */}
          <div className="text-xs text-muted-foreground space-y-1 bg-muted/30 p-3 rounded-lg">
            <p>💡 温馨提示：</p>
            <p>• 充值成功后，系统将自动继续发布任务流程</p>
            <p>• 任务发布后，预算金额将被冻结在担保账户中</p>
            <p>• 任务完成后，资金将自动结算给创作者</p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={handleRecharge}
            disabled={loading}
          >
            {loading ? '充值中...' : '确认充值'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
