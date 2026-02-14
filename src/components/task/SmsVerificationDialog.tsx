import { useState, useEffect } from 'react';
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
import { Shield, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { sendSmsCode, verifySmsCode } from '@/db/api';

interface SmsVerificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mobile: string;
  amount: number;
  onVerifySuccess: () => void;
}

export default function SmsVerificationDialog({
  open,
  onOpenChange,
  mobile,
  amount,
  onVerifySuccess,
}: SmsVerificationDialogProps) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [debugCode, setDebugCode] = useState<string | null>(null);

  // 倒计时逻辑
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // 自动发送验证码（弹窗打开时）
  useEffect(() => {
    if (open && countdown === 0) {
      handleSendCode();
    }
  }, [open]);

  // 发送验证码
  const handleSendCode = async () => {
    if (countdown > 0) return;

    setSendingCode(true);
    try {
      const result = await sendSmsCode(mobile, 'task_payment');
      
      // 测试模式下显示验证码
      if (result.debug_code) {
        setDebugCode(result.debug_code);
        toast.success(`验证码已发送（测试码：${result.debug_code}）`, {
          duration: 5000,
        });
      } else {
        toast.success('验证码已发送，请查收短信');
      }
      
      setCountdown(60);
    } catch (error: any) {
      console.error('发送验证码失败:', error);
      toast.error(error.message || '发送验证码失败，请重试');
    } finally {
      setSendingCode(false);
    }
  };

  // 验证验证码
  const handleVerify = async () => {
    if (!code || code.length !== 6) {
      toast.error('请输入6位验证码');
      return;
    }

    setLoading(true);
    try {
      await verifySmsCode(mobile, code, 'task_payment');
      toast.success('验证成功！');
      onVerifySuccess();
      onOpenChange(false);
      // 重置状态
      setCode('');
      setDebugCode(null);
    } catch (error: any) {
      console.error('验证失败:', error);
      toast.error(error.message || '验证失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 一键填充（测试模式）
  const handleQuickFill = () => {
    if (debugCode) {
      setCode(debugCode);
      toast.info('已自动填充验证码');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            安全验证
          </DialogTitle>
          <DialogDescription>
            为保障您的账户安全，支付金额 ≥200元 需要进行短信验证
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* 支付信息提示 */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">支付金额：</span>
                  <span className="font-bold text-primary">¥{amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">验证手机：</span>
                  <span className="font-medium">{mobile}</span>
                </div>
              </div>
            </AlertDescription>
          </Alert>

          {/* 验证码输入 */}
          <div className="space-y-2">
            <Label htmlFor="sms-code">短信验证码</Label>
            <div className="flex gap-2">
              <Input
                id="sms-code"
                type="text"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="请输入6位验证码"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleSendCode}
                disabled={countdown > 0 || sendingCode}
                className="shrink-0"
              >
                {sendingCode ? '发送中...' : countdown > 0 ? `${countdown}秒` : '获取验证码'}
              </Button>
            </div>
          </div>

          {/* 测试模式提示 */}
          {debugCode && (
            <Alert className="bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800">
              <CheckCircle2 className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
              <AlertDescription className="text-yellow-800 dark:text-yellow-200">
                <div className="space-y-2">
                  <p className="text-sm font-medium">🧪 测试模式</p>
                  <p className="text-xs">验证码：<span className="font-mono font-bold">{debugCode}</span></p>
                  <p className="text-xs">万能码：<span className="font-mono font-bold">123456</span></p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleQuickFill}
                    className="mt-2 w-full"
                  >
                    一键填充
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* 温馨提示 */}
          <div className="text-xs text-muted-foreground space-y-1 bg-muted/30 p-3 rounded-lg">
            <p>💡 温馨提示：</p>
            <p>• 验证码5分钟内有效，请及时输入</p>
            <p>• 同一手机号60秒内只能发送一次</p>
            <p>• 验证通过后将自动完成任务发布</p>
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
            onClick={handleVerify}
            disabled={loading || code.length !== 6}
          >
            {loading ? '验证中...' : '确认验证'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
