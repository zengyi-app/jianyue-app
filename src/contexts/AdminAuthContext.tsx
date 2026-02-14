/**
 * 管理员认证上下文
 * 
 * 功能：
 * 1. 管理 admin_token 的存储和验证
 * 2. 提供管理员登录/登出功能
 * 3. 与普通用户认证完全隔离
 */

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/db/supabase';

interface AdminUser {
  admin_user_id: string;
  user_id: string;
  role: string;
  phone?: string;
}

interface AdminAuthContextType {
  adminToken: string | null;
  adminUser: AdminUser | null;
  isAdminAuthenticated: boolean;
  loading: boolean;
  adminLogin: (phone: string, code: string, sessionId: string) => Promise<void>;
  adminLogout: () => void;
  refreshAdminAuth: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const ADMIN_TOKEN_KEY = 'admin_token';
const ADMIN_USER_KEY = 'admin_user';

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  // 初始化：从 localStorage 恢复管理员登录状态
  useEffect(() => {
    const storedToken = localStorage.getItem(ADMIN_TOKEN_KEY);
    const storedUser = localStorage.getItem(ADMIN_USER_KEY);

    if (storedToken && storedUser) {
      setAdminToken(storedToken);
      setAdminUser(JSON.parse(storedUser));
    }

    setLoading(false);
  }, []);

  /**
   * 管理员登录
   */
  const adminLogin = async (phone: string, code: string, sessionId: string) => {
    try {
      // 调用管理员登录 Edge Function
      const { data, error } = await supabase.functions.invoke('admin-login', {
        body: { phone, code, sessionId },
      });

      if (error) {
        const errorMsg = await error?.context?.text?.();
        throw new Error(errorMsg || error.message || '登录失败');
      }

      if (!data?.success) {
        throw new Error(data?.error || '登录失败');
      }

      const { admin_token, role, user_id } = data.data;

      // 构造管理员用户信息
      const adminUserInfo: AdminUser = {
        admin_user_id: user_id, // 这里简化处理，实际应该返回 admin_user_id
        user_id: user_id,
        role: role,
        phone: phone,
      };

      // 保存到状态和 localStorage
      setAdminToken(admin_token);
      setAdminUser(adminUserInfo);
      localStorage.setItem(ADMIN_TOKEN_KEY, admin_token);
      localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(adminUserInfo));

    } catch (error) {
      console.error('管理员登录失败:', error);
      throw error;
    }
  };

  /**
   * 管理员登出
   */
  const adminLogout = () => {
    setAdminToken(null);
    setAdminUser(null);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_USER_KEY);
  };

  /**
   * 刷新管理员认证状态
   */
  const refreshAdminAuth = async () => {
    // 这里可以添加验证 token 是否仍然有效的逻辑
    // 暂时简单实现
    const storedToken = localStorage.getItem(ADMIN_TOKEN_KEY);
    const storedUser = localStorage.getItem(ADMIN_USER_KEY);

    if (storedToken && storedUser) {
      setAdminToken(storedToken);
      setAdminUser(JSON.parse(storedUser));
    } else {
      setAdminToken(null);
      setAdminUser(null);
    }
  };

  const value: AdminAuthContextType = {
    adminToken,
    adminUser,
    isAdminAuthenticated: !!adminToken && !!adminUser,
    loading,
    adminLogin,
    adminLogout,
    refreshAdminAuth,
  };

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (context === undefined) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}
