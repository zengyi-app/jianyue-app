/**
 * 管理员路由守卫
 * 
 * 功能：
 * 1. 验证管理员是否已登录（检查 admin_token）
 * 2. 未登录则重定向到管理员登录页
 * 3. 可选的权限检查
 */
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '@/contexts/AdminAuthContext';

interface AdminRouteGuardProps {
  children: React.ReactNode;
  requiredRole?: 'super_admin' | 'admin';
}

export default function AdminRouteGuard({ children, requiredRole }: AdminRouteGuardProps) {
  const { isAdminAuthenticated, adminUser, loading } = useAdminAuth();
  const location = useLocation();

  useEffect(() => {
    // 记录访问日志
    if (isAdminAuthenticated && adminUser) {
      console.log('管理员访问:', location.pathname, adminUser.phone);
    }
  }, [isAdminAuthenticated, adminUser, location]);

  // 加载中
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-muted-foreground">加载中...</p>
        </div>
      </div>
    );
  }

  // 未登录，跳转到管理员登录页
  if (!isAdminAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  // 检查角色权限
  if (requiredRole && adminUser?.role !== requiredRole && adminUser?.role !== 'super_admin') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <div className="text-6xl">🚫</div>
          <h1 className="text-2xl font-bold">权限不足</h1>
          <p className="text-muted-foreground">
            您没有访问此页面的权限，请联系超级管理员。
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
