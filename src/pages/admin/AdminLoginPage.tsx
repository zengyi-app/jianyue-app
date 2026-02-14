/**
 * 管理员登录页面
 * 
 * 功能：
 * 1. 手机号 + 短信验证码登录
 * 2. 仅限管理员手机号登录
 * 3. 登录成功后跳转到管理后台
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '@/contexts/AdminAuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Shield, ArrowLeft } from 'lucide-react';
import { supabase } from '@/db/supabase';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { adminLogin } = useAdminAuth();

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  /**
   * 发送短信验证码
   */
  const handleSendCode = async () => {
    if (!phone) {
      toast.error('请输入手机号');
      return;
    }

    if (!/^1[3-9]\d{9}$/.test(phone)) {
      toast.error('手机号格式不正确');
      return;
    }

    try {
      setSendingCode(true);

      // 调用发送短信验证码 Edge Function
      const { data, error } = await supabase.functions.invoke('send-sms-code', {
        body: { mobile: phone },
      });

      if (error) {
        const errorMsg = await error?.context?.text?.();
        throw new Error(errorMsg || '发送验证码失败');
      }

      if (!data?.success) {
        throw new Error(data?.error || '发送验证码失败');
      }

      // 保存 sessionId
      setSessionId(data.data.sessionId);
      toast.success('验证码已发送');

      // 开始倒计时
      setCountdown(60);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

    } catch (error) {
      console.error('发送验证码失败:', error);
      toast.error(error instanceof Error ? error.message : '发送验证码失败');
    } finally {
      setSendingCode(false);
    }
  };

  /**
   * 管理员登录
   */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!phone || !code) {
      toast.error('请填写完整信息');
      return;
    }

    // 如果使用万能验证码，不需要 sessionId
    if (code !== '123456' && !sessionId) {
      toast.error('请先获取验证码');
      return;
    }

    try {
      setLoading(true);
      // 使用万能验证码时，sessionId 可以是任意值
      const finalSessionId = sessionId || 'universal-code-session';
      await adminLogin(phone, code, finalSessionId);
      toast.success('登录成功');
      navigate('/admin/dashboard');
    } catch (error) {
      console.error('登录失败:', error);
      toast.error(error instanceof Error ? error.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-secondary/5 p-4">
      <div className="w-full max-w-md">
        {/* 返回按钮 */}
        <Button
          variant="ghost"
          onClick={() => navigate('/')}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          返回首页
        </Button>

        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            <CardTitle className="text-2xl">管理员登录</CardTitle>
            <CardDescription>
              使用管理员手机号登录后台系统
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              {/* 手机号 */}
              <div className="space-y-2">
                <Label htmlFor="phone">手机号</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="请输入管理员手机号"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={11}
                  disabled={loading}
                />
              </div>

              {/* 验证码 */}
              <div className="space-y-2">
                <Label htmlFor="code">短信验证码</Label>
                <div className="flex gap-2">
                  <Input
                    id="code"
                    type="text"
                    placeholder="请输入验证码"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    maxLength={6}
                    disabled={loading}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSendCode}
                    disabled={sendingCode || countdown > 0 || loading}
                    className="w-28"
                  >
                    {countdown > 0 ? `${countdown}秒` : sendingCode ? '发送中...' : '获取验证码'}
                  </Button>
                </div>
              </div>

              {/* 登录按钮 */}
              <Button
                type="submit"
                className="w-full"
                disabled={loading || !phone || !code}
              >
                {loading ? '登录中...' : '登录'}
              </Button>

              {/* 提示信息 */}
              <div className="text-center text-sm text-muted-foreground space-y-1">
                <p>仅限授权管理员登录</p>
                <p>验证码有效期5分钟</p>
                <p className="text-primary font-medium">开发阶段：可使用万能验证码 123456</p>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
