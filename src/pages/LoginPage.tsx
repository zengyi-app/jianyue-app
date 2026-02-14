import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as { from?: string })?.from || '/';

  // 登录
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!phone || phone.length !== 11) {
      toast.error('请输入正确的11位手机号');
      return;
    }

    setLoading(true);
    try {
      await signIn(phone);
      toast.success('登录成功');
      navigate(from, { replace: true });
    } catch (error: unknown) {
      console.error('登录失败:', error);
      toast.error(error instanceof Error ? error.message : '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">欢迎来到剪约</CardTitle>
          <CardDescription className="text-center">
            视频制作任务对接平台
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="phone">手机号</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="请输入11位手机号"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={11}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? '登录中...' : '登录'}
            </Button>

            <div className="space-y-2 text-sm text-muted-foreground text-center">
              <p>开发模式：直接输入手机号即可登录</p>
              <p>首次登录将自动注册账号</p>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
