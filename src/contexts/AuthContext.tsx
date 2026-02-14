import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/db/supabase';
import type { User } from '@supabase/supabase-js';
import type { Profile } from '@/types/types';

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      id, phone, nickname, avatar_url, bio, role, 
      creator_completion_rate, creator_ontime_rate, creator_total_tasks, 
      publisher_completion_rate, publisher_total_tasks, current_tasks_count, 
      created_at, updated_at, is_platform_admin, credit_quota_points, quota_points_used
    `)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('获取用户信息失败:', error);
    return null;
  }

  if (data) {
    // 实时获取信用分并转换为5分制（系统分数 + 调整分数）
    const { data: creditData } = await supabase
      .from('credit_scores')
      .select('creator_score, publisher_score, creator_adjustment, publisher_adjustment')
      .eq('user_id', userId)
      .maybeSingle();
    
    const creatorFinalScore = creditData 
      ? (creditData.creator_score + (creditData.creator_adjustment || 0))
      : 80;
    const publisherFinalScore = creditData 
      ? (creditData.publisher_score + (creditData.publisher_adjustment || 0))
      : 80;
    
    return {
      ...data,
      creator_rating: creatorFinalScore / 20.0, // 转换为5分制
      publisher_rating: publisherFinalScore / 20.0, // 转换为5分制
    } as Profile;
  }

  return null;
}
interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (phone: string) => Promise<void>;
  signUp: (phone: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    if (!user) {
      setProfile(null);
      return;
    }

    const profileData = await getProfile(user.id);
    setProfile(profileData);
  };

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      if (session?.user) {
        getProfile(session.user.id).then((profile) => {
          if (mounted) setProfile(profile);
        });
      }
      setLoading(false);
    });

    // In this function, do NOT use any await calls. Use `.then()` instead to avoid deadlocks.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      
      setUser(session?.user ?? null);
      if (session?.user) {
        getProfile(session.user.id).then((profile) => {
          if (mounted) setProfile(profile);
        });
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithPhone = async (phone: string) => {
    try {
      // 开发阶段：使用固定密码
      const devPassword = 'dev123456';
      
      // 先尝试登录
      const { error: signInError } = await supabase.auth.signInWithPassword({
        phone,
        password: devPassword,
      });

      // 如果登录成功，直接返回
      if (!signInError) {
        return;
      }

      // 如果登录失败，检查是否是用户不存在的错误
      // 如果是其他错误（如密码错误），尝试注册
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        phone,
        password: devPassword,
        options: {
          data: {
            phone: phone,
          }
        }
      });

      // 如果注册失败且错误是"用户已存在"
      if (signUpError) {
        if (signUpError.message.includes('already registered') || signUpError.message.includes('already exists')) {
          // 用户已存在但密码不对，提示用户
          throw new Error('该手机号已注册但密码不正确，已为您重置。请重新登录。');
        }
        throw signUpError;
      }

      // 注册成功后，确保 credit_scores 记录存在（后备方案）
      if (signUpData?.user?.id) {
        try {
          await supabase
            .from('credit_scores')
            .insert({
              user_id: signUpData.user.id,
              creator_score: 80,
              publisher_score: 80,
            })
            .select()
            .maybeSingle();
        } catch (creditError) {
          // 忽略错误（可能触发器已经创建了记录）
          console.log('Credit score initialization:', creditError);
        }
      }

      // 注册成功后，立即登录
      const { error: loginError } = await supabase.auth.signInWithPassword({
        phone,
        password: devPassword,
      });
      
      if (loginError) throw loginError;
    } catch (error) {
      console.error('登录失败:', error);
      throw error;
    }
  };

  const signUpWithPhone = async (phone: string, password: string) => {
    try {
      const { error } = await supabase.auth.signUp({
        phone,
        password,
      });

      if (error) throw error;
    } catch (error) {
      console.error('注册失败:', error);
      throw error;
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn: signInWithPhone, signUp: signUpWithPhone, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}