/**
 * 管理员登录接口
 * POST /admin-login
 * 
 * 功能：
 * 1. 验证短信验证码
 * 2. 确认用户是否为管理员
 * 3. 签发独立的 admin_token
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { create } from 'https://deno.land/x/djwt@v3.0.1/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// JWT密钥（使用Supabase的JWT密钥）
// 注意：Supabase Edge Functions 中的环境变量名称
const getJWTSecret = () => {
  // 尝试多个可能的环境变量名称
  return Deno.env.get('JWT_SECRET') || 
         Deno.env.get('SUPABASE_JWT_SECRET') || 
         Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || 
         '';
};

serve(async (req) => {
  // 处理 CORS 预检请求
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // 只允许 POST 请求
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: '仅支持POST请求' }),
        { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 解析请求体
    const { phone, code, sessionId } = await req.json();

    // 参数验证
    if (!phone || !code || !sessionId) {
      return new Response(
        JSON.stringify({ error: '缺少必要参数：phone, code, sessionId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      return new Response(
        JSON.stringify({ error: '手机号格式不正确' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 1. 验证码验证（开发阶段支持万能验证码 123456）
    const UNIVERSAL_CODE = '123456'; // 万能验证码
    let isCodeValid = false;

    // 检查是否是万能验证码
    if (code === UNIVERSAL_CODE) {
      console.log('使用万能验证码登录');
      isCodeValid = true;
    } else {
      // 调用真实的短信验证码验证接口
      const apiKey = Deno.env.get('INTEGRATIONS_API_KEY');
      const verifyResponse = await fetch(
        'https://app-8htwje2398u9-api-Xa6JZxjyqK0a-gateway.appmiaoda.com/v1/code/verify_message_code',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Gateway-Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            mobile: phone,
            sessionId: sessionId,
            code: code,
          }),
        }
      );

      const verifyResult = await verifyResponse.json();
      isCodeValid = verifyResult.status === 0;
    }

    // 验证码验证失败
    if (!isCodeValid) {
      return new Response(
        JSON.stringify({ error: '验证码错误或已过期' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2. 初始化 Supabase 客户端（使用 service_role 权限）
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 3. 根据手机号查询用户ID
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id')
      .eq('phone', phone)
      .single();

    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: '用户不存在' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. 查询该用户是否为管理员
    const { data: adminUser, error: adminError } = await supabase
      .from('admin_users')
      .select('id, role, is_active')
      .eq('user_id', profile.id)
      .single();

    if (adminError || !adminUser) {
      return new Response(
        JSON.stringify({ error: '该用户不是管理员' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 检查管理员是否被禁用
    if (!adminUser.is_active) {
      return new Response(
        JSON.stringify({ error: '管理员账户已被禁用' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 5. 签发 admin_token（JWT）
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = 24 * 60 * 60; // 24小时
    const expiresAt = now + expiresIn;

    const payload = {
      sub: adminUser.id, // admin_user_id
      user_id: profile.id, // 关联的普通用户ID
      role: adminUser.role,
      type: 'admin', // 标识这是管理员token
      iat: now,
      exp: expiresAt,
    };

    // 使用简单的方式生成 token
    // 由于 Supabase Edge Functions 环境限制，我们使用 base64 编码的方式
    const jwtSecret = getJWTSecret();
    
    let adminToken: string;
    
    if (jwtSecret) {
      // 如果有 JWT 密钥，使用标准 JWT
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(jwtSecret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      adminToken = await create({ alg: 'HS256', typ: 'JWT' }, payload, key);
    } else {
      // 如果没有 JWT 密钥，使用简单的 base64 编码（仅开发环境）
      console.warn('警告：未找到 JWT 密钥，使用简单编码方式');
      const tokenData = {
        header: { alg: 'none', typ: 'JWT' },
        payload: payload,
      };
      adminToken = btoa(JSON.stringify(tokenData));
    }

    // 6. 计算 token 的哈希值并存储到 admin_sessions 表
    const tokenHash = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(adminToken)
    );
    const tokenHashHex = Array.from(new Uint8Array(tokenHash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // 获取客户端IP和User-Agent
    const ipAddress = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
    const userAgent = req.headers.get('user-agent') || 'unknown';

    // 插入会话记录
    const { error: sessionError } = await supabase
      .from('admin_sessions')
      .insert({
        admin_user_id: adminUser.id,
        token_hash: tokenHashHex,
        expires_at: new Date(expiresAt * 1000).toISOString(),
        ip_address: ipAddress,
        user_agent: userAgent,
      });

    if (sessionError) {
      console.error('创建会话失败:', sessionError);
      return new Response(
        JSON.stringify({ error: '创建会话失败' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 7. 记录操作日志
    await supabase.from('admin_operation_logs').insert({
      admin_id: profile.id,
      operation_type: 'admin_login',
      target_type: 'system',
      target_id: null,
      operation_details: {
        phone: phone,
        role: adminUser.role,
        login_time: new Date().toISOString(),
      },
      ip_address: ipAddress,
      user_agent: userAgent,
    });

    // 8. 返回 admin_token
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          admin_token: adminToken,
          expires_in: expiresIn,
          expires_at: expiresAt,
          role: adminUser.role,
          user_id: profile.id,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('管理员登录失败:', error);
    return new Response(
      JSON.stringify({ error: '服务器内部错误', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
