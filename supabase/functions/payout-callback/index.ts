/**
 * 提现打款回调接口
 * 路径：/api/callback/payout/
 * 
 * 功能：
 * 1. 接收第三方支付平台的打款结果回调
 * 2. 验证回调签名（安全性）
 * 3. 更新提现订单状态
 * 4. 处理打款成功或失败的后续逻辑
 */

import { createClient } from 'jsr:@supabase/supabase-js@2';

// CORS 头
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PayoutCallbackPayload {
  order_id: string; // 我们的订单ID
  third_party_order_no: string; // 第三方订单号
  status: 'success' | 'failed'; // 打款状态
  amount: number; // 打款金额
  failure_reason?: string; // 失败原因
  callback_time: string; // 回调时间
  sign?: string; // 签名（用于验证）
}

Deno.serve(async (req) => {
  // 处理 CORS 预检请求
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 只接受 POST 请求
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'Method not allowed' }),
        { 
          status: 405, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // 解析请求体
    const payload: PayoutCallbackPayload = await req.json();
    console.log('收到打款回调:', payload);

    // 验证必填字段
    if (!payload.order_id || !payload.third_party_order_no || !payload.status) {
      return new Response(
        JSON.stringify({ error: '缺少必填字段' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // TODO: 验证签名（生产环境必须实现）
    // const isValidSign = verifySign(payload);
    // if (!isValidSign) {
    //   return new Response(
    //     JSON.stringify({ error: '签名验证失败' }),
    //     { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    //   );
    // }

    // 创建 Supabase 客户端（使用 service role key）
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 根据打款状态调用不同的 RPC 函数
    if (payload.status === 'success') {
      // 打款成功
      const { error } = await supabase.rpc('complete_withdrawal_payout', {
        p_order_id: payload.order_id,
        p_callback_data: payload
      });

      if (error) {
        console.error('完成提现失败:', error);
        return new Response(
          JSON.stringify({ error: '处理失败', details: error.message }),
          { 
            status: 500, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
          }
        );
      }

      console.log('提现完成成功:', payload.order_id);
    } else {
      // 打款失败
      const { error } = await supabase.rpc('fail_withdrawal_payout', {
        p_order_id: payload.order_id,
        p_failure_reason: payload.failure_reason || '打款失败',
        p_callback_data: payload
      });

      if (error) {
        console.error('标记提现失败失败:', error);
        return new Response(
          JSON.stringify({ error: '处理失败', details: error.message }),
          { 
            status: 500, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
          }
        );
      }

      console.log('提现失败处理成功:', payload.order_id);
    }

    // 返回成功响应
    return new Response(
      JSON.stringify({ 
        success: true, 
        message: '回调处理成功',
        order_id: payload.order_id 
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error) {
    console.error('处理回调失败:', error);
    return new Response(
      JSON.stringify({ 
        error: '服务器错误', 
        details: error instanceof Error ? error.message : String(error) 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
