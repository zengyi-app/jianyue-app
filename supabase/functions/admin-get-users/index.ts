/**
 * 管理员获取用户列表接口（示例）
 * GET /admin-get-users
 * 
 * 功能：
 * 1. 验证管理员Token
 * 2. 获取所有用户列表（不受RLS限制）
 * 3. 记录操作日志
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { verifyAdminToken, logAdminOperation } from '../_shared/admin-auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

serve(async (req) => {
  // 处理 CORS 预检请求
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // 1. 验证管理员Token
    const authHeader = req.headers.get('Authorization');
    const authResult = await verifyAdminToken(authHeader);

    if (!authResult.success) {
      return new Response(
        JSON.stringify({ error: authResult.error }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const admin = authResult.admin!;

    // 2. 初始化 Supabase 客户端（使用 service_role 权限，绕过RLS）
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 3. 解析查询参数
    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const pageSize = parseInt(url.searchParams.get('page_size') || '20');
    const search = url.searchParams.get('search') || '';

    // 4. 查询用户列表（不受RLS限制）
    let query = supabase
      .from('profiles')
      .select('*', { count: 'exact' });

    // 搜索条件
    if (search) {
      query = query.or(`phone.ilike.%${search}%,nickname.ilike.%${search}%`);
    }

    // 分页
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    // 排序
    query = query.order('created_at', { ascending: false });

    const { data: users, error, count } = await query;

    if (error) {
      console.error('查询用户列表失败:', error);
      return new Response(
        JSON.stringify({ error: '查询失败' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 5. 记录操作日志
    await logAdminOperation(
      admin.user_id,
      'get_users_list',
      'users',
      null,
      { page, page_size: pageSize, search, result_count: users?.length || 0 },
      req
    );

    // 6. 返回结果
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          users: users || [],
          pagination: {
            page,
            page_size: pageSize,
            total: count || 0,
            total_pages: Math.ceil((count || 0) / pageSize),
          },
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('获取用户列表失败:', error);
    return new Response(
      JSON.stringify({ error: '服务器内部错误', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
