import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getAllZones } from '@/config/zones';
import { ArrowRight, Sparkles, Shield } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cancelExpiredTasks } from '@/db/api';

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const zones = getAllZones();

  useEffect(() => {
    // 自动清理过期任务（静默执行）
    cancelExpiredTasks().catch(err => console.error('Auto clean failed:', err));
  }, []);

  // 只有手机号为 13881862640 的用户才能看到管理员入口
  const isAdminUser = user?.phone === '13881862640';

  return (
    <MainLayout>
      <div className="p-4 space-y-6">
        {/* 头部 */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold">专区广场</h1>
          </div>
          <p className="text-muted-foreground">选择专区，找到最适合您的视频制作任务</p>
        </div>

        {/* 专区列表 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {zones.map((zone) => (
            <Card
              key={zone.id}
              className="hover:shadow-lg transition-all cursor-pointer group"
              onClick={() => navigate(`/zones/${zone.id}`)}
            >
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`text-4xl bg-gradient-to-r ${zone.color} bg-clip-text text-transparent`}>
                      {zone.icon}
                    </div>
                    <div>
                      <CardTitle className="text-xl group-hover:text-primary transition-colors">
                        {zone.name}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {zone.shortDesc}
                      </CardDescription>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  {zone.description}
                </p>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    预算范围: ¥{zone.budgetRange.min}
                    {zone.budgetRange.max > 0 ? ` - ¥${zone.budgetRange.max}` : '（免费）'}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 快速发布 */}
        <Card className="bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
          <CardContent className="py-8 text-center">
            <h3 className="text-xl font-bold mb-2">有视频制作需求？</h3>
            <p className="text-muted-foreground mb-4">
              选择合适的专区，发布您的任务，让专业创作者为您服务
            </p>
            <Button size="lg" onClick={() => navigate('/publish')}>
              立即发布任务
            </Button>
          </CardContent>
        </Card>

        {/* 管理员入口（仅 13881862640 登录后可见） */}
        {isAdminUser && (
          <Card className="bg-gradient-to-r from-secondary/10 to-secondary/5 border-secondary/20">
            <CardContent className="py-6 text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Shield className="w-5 h-5 text-secondary-foreground" />
                <h3 className="text-lg font-bold">管理员入口</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                您拥有管理员权限，可以访问管理后台
              </p>
              <Button 
                variant="outline" 
                onClick={() => navigate('/admin/login')}
              >
                进入管理后台
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
