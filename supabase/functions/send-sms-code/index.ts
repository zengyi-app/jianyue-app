/**
 * 发送短信验证码接口
 * POST /send-sms-code
 * 
 * 功能：
 * 1. 调用短信验证码API发送验证码
 * 2. 返回 sessionId 用于后续验证
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
    const { mobile } = await req.json();

    // 参数验证
    if (!mobile) {
      return new Response(
        JSON.stringify({ error: '缺少必要参数：mobile' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 验证手机号格式
    if (!/^1[3-9]\d{9}$/.test(mobile)) {
      return new Response(
        JSON.stringify({ error: '手机号格式不正确' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 调用短信验证码API
    const apiKey = Deno.env.get('INTEGRATIONS_API_KEY');
    const response = await fetch(
      'https://app-8htwje2398u9-api-W9z3M74x6ZNL-gateway.appmiaoda.com/v1/code/send_message',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gateway-Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ mobile }),
      }
    );

    const result = await response.json();

    // 检查发送结果
    if (result.status !== 0) {
      return new Response(
        JSON.stringify({ error: result.msg || '发送验证码失败' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 返回 sessionId
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          sessionId: result.data.sessionId,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('发送短信验证码失败:', error);
    return new Response(
      JSON.stringify({ error: '服务器内部错误', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
