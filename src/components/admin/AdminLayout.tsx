/**
 * 管理后台布局组件
 */
import { ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '@/contexts/AdminAuthContext';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import {
  Shield,
  LayoutDashboard,
  Users,
  AlertCircle,
  FileText,
  Briefcase,
  Wallet,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useState } from 'react';

interface AdminLayoutProps {
  children: ReactNode;
}

interface NavItem {
  name: string;
  path: string;
  icon: React.ElementType;
  badge?: number;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { adminUser, adminLogout } = useAdminAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems: NavItem[] = [
    {
      name: '仪表盘',
      path: '/admin/dashboard',
      icon: LayoutDashboard,
    },
    {
      name: '纠纷仲裁',
      path: '/admin/disputes',
      icon: AlertCircle,
    },
    {
      name: '用户管理',
      path: '/admin/users',
      icon: Users,
    },
    {
      name: '内容审核',
      path: '/admin/reviews',
      icon: FileText,
    },
    {
      name: '任务监控',
      path: '/admin/tasks',
      icon: Briefcase,
    },
    {
      name: '提现审核',
      path: '/admin/withdrawals',
      icon: Wallet,
    },
    {
      name: '额度规则',
      path: '/admin/quota-rules',
      icon: Settings,
    },
  ];

  const handleLogout = () => {
    if (confirm('确定要退出登录吗？')) {
      adminLogout();
      navigate('/admin/login');
    }
  };

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  return (
    <div className="min-h-screen bg-muted/30">
      {/* 顶部导航栏 */}
      <header className="bg-background border-b sticky top-0 z-20">
        <div className="h-16 px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>
            <Shield className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-lg font-bold">剪约管理后台</h1>
              <p className="text-xs text-muted-foreground hidden sm:block">
                视频任务平台管理系统
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium">{adminUser?.phone || '管理员'}</p>
              <p className="text-xs text-muted-foreground">
                {adminUser?.role === 'super_admin' ? '超级管理员' : '管理员'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">退出</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* 侧边栏 - 桌面端 */}
        <aside className="hidden lg:block w-64 border-r bg-background sticky top-16 h-[calc(100vh-4rem)]">
          <ScrollArea className="h-full py-4">
            <nav className="space-y-1 px-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <Button
                    key={item.path}
                    variant={active ? 'secondary' : 'ghost'}
                    className={cn(
                      'w-full justify-start',
                      active && 'bg-primary/10 text-primary hover:bg-primary/20'
                    )}
                    onClick={() => navigate(item.path)}
                  >
                    <Icon className="w-4 h-4 mr-3" />
                    {item.name}
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="ml-auto bg-destructive text-destructive-foreground text-xs px-2 py-0.5 rounded-full">
                        {item.badge}
                      </span>
                    )}
                  </Button>
                );
              })}
            </nav>
          </ScrollArea>
        </aside>

        {/* 侧边栏 - 移动端 */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <aside
              className="w-64 bg-background border-r h-full"
              onClick={(e) => e.stopPropagation()}
            >
              <ScrollArea className="h-full py-4">
                <nav className="space-y-1 px-3">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.path);
                    return (
                      <Button
                        key={item.path}
                        variant={active ? 'secondary' : 'ghost'}
                        className={cn(
                          'w-full justify-start',
                          active && 'bg-primary/10 text-primary hover:bg-primary/20'
                        )}
                        onClick={() => {
                          navigate(item.path);
                          setSidebarOpen(false);
                        }}
                      >
                        <Icon className="w-4 h-4 mr-3" />
                        {item.name}
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="ml-auto bg-destructive text-destructive-foreground text-xs px-2 py-0.5 rounded-full">
                            {item.badge}
                          </span>
                        )}
                      </Button>
                    );
                  })}
                </nav>
              </ScrollArea>
            </aside>
          </div>
        )}

        {/* 主内容区 */}
        <main className="flex-1 min-w-0">
          <div className="container mx-auto px-4 py-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
