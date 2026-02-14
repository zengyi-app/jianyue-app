import { useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface RouteGuardProps {
  children: React.ReactNode;
}

// Please add the pages that can be accessed without logging in to PUBLIC_ROUTES.
const PUBLIC_ROUTES = ['/login', '/403', '/404'];

function matchPublicRoute(path: string, patterns: string[]) {
  return patterns.some(pattern => {
    if (pattern.includes('*')) {
      const regex = new RegExp('^' + pattern.replace('*', '.*') + '$');
      return regex.test(path);
    }
    return path === pattern;
  });
}

export function RouteGuard({ children }: RouteGuardProps) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // 使用 useMemo 缓存公开路由检查结果
  const isPublicRoute = useMemo(
    () => matchPublicRoute(location.pathname, PUBLIC_ROUTES),
    [location.pathname]
  );

  // 使用 useCallback 稳定导航函数
  const handleRedirect = useCallback(() => {
    if (!loading && !user && !isPublicRoute && location.pathname !== '/login') {
      navigate('/login', { state: { from: location.pathname }, replace: true });
    }
  }, [loading, user, isPublicRoute, location.pathname, navigate]);

  useEffect(() => {
    handleRedirect();
  }, [handleRedirect]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return <>{children}</>;
}