/**
 * 管理员Token验证工具函数
 * 
 * 用于在其他 Edge Functions 中验证管理员身份
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { verify } from 'https://deno.land/x/djwt@v3.0.1/mod.ts';

// JWT密钥
const getJWTSecret = () => {
  return Deno.env.get('JWT_SECRET') || 
         Deno.env.get('SUPABASE_JWT_SECRET') || 
         Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || 
         '';
};

export interface AdminAuthResult {
  success: boolean;
  admin?: {
    admin_user_id: string;
    user_id: string;
    role: string;
  };
  error?: string;
}

/**
 * 验证管理员Token
 * @param authHeader Authorization header value
 * @returns AdminAuthResult
 */
export async function verifyAdminToken(authHeader: string | null): Promise<AdminAuthResult> {
  try {
    // 检查 Authorization header
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return { success: false, error: '缺少认证Token' };
    }

    const token = authHeader.substring(7); // 移除 "Bearer " 前缀

    // 验证 JWT
    const jwtSecret = getJWTSecret();
    
    let payload: any;
    
    if (jwtSecret) {
      // 标准 JWT 验证
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(jwtSecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify']
      );

      try {
        payload = await verify(token, key);
      } catch (error) {
        return { success: false, error: 'Token无效或已过期' };
      }
    } else {
      // 简单编码方式验证（仅开发环境）
      try {
        const tokenData = JSON.parse(atob(token));
        payload = tokenData.payload;
      } catch (error) {
        return { success: false, error: 'Token无效或已过期' };
      }
    }

    // 检查 token 类型
    if (payload.type !== 'admin') {
      return { success: false, error: '这不是管理员Token' };
    }

    // 检查过期时间
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return { success: false, error: 'Token已过期' };
    }

    // 计算 token 哈希
    const tokenHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(token)
    );
    const tokenHashHex = Array.from(new Uint8Array(tokenHash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // 初始化 Supabase 客户端
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 验证会话是否存在且未过期
    const { data: session, error: sessionError } = await supabase
      .from('admin_sessions')
      .select('id, admin_user_id, expires_at')
      .eq('token_hash', tokenHashHex)
      .single();

    if (sessionError || !session) {
      return { success: false, error: '会话不存在或已失效' };
    }

    // 检查会话是否过期
    if (new Date(session.expires_at) < new Date()) {
      return { success: false, error: '会话已过期' };
    }

    // 更新最后使用时间
    await supabase
      .from('admin_sessions')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', session.id);

    // 验证管理员是否仍然有效
    const { data: adminUser, error: adminError } = await supabase
      .from('admin_users')
      .select('id, user_id, role, is_active')
      .eq('id', payload.sub)
      .single();

    if (adminError || !adminUser || !adminUser.is_active) {
      return { success: false, error: '管理员账户已被禁用' };
    }

    // 返回管理员信息
    return {
      success: true,
      admin: {
        admin_user_id: adminUser.id,
        user_id: adminUser.user_id,
        role: adminUser.role,
      },
    };

  } catch (error) {
    console.error('验证管理员Token失败:', error);
    return { success: false, error: '验证失败' };
  }
}

/**
 * 记录管理员操作日志
 */
export async function logAdminOperation(
  adminUserId: string,
  operationType: string,
  targetType: string | null,
  targetId: string | null,
  details: any,
  req: Request
) {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const ipAddress = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
    const userAgent = req.headers.get('user-agent') || 'unknown';

    await supabase.from('admin_operation_logs').insert({
      admin_id: adminUserId,
      operation_type: operationType,
      target_type: targetType,
      target_id: targetId,
      operation_details: details,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (error) {
    console.error('记录操作日志失败:', error);
  }
}
