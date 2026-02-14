import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { user_id, new_score, score_change, action_type, description } = await req.json();

    console.log('发送信用分减分通知:', { user_id, new_score, score_change, action_type });

    // 行为类型映射
    const actionTypeLabels: Record<string, string> = {
      bad_rating: '收到差评',
      overtime_delivery: '超时交付',
      creator_cancel: '取消任务',
      publisher_cancel: '任务被取消',
      score_decay: '不活跃扣分',
    };

    const actionLabel = actionTypeLabels[action_type] || action_type;

    // 创建通知
    const { error: notificationError } = await supabase.from('notifications').insert({
      user_id,
      type: 'credit_updated',
      title: '信用分已扣减',
      content: `${actionLabel}，您的信用分已更新至${new_score.toFixed(0)}分（${score_change.toFixed(1)}分）`,
      related_type: 'system',
      metadata: {
        new_score,
        score_change,
        action_type,
        description,
        action_url: '/profile',
      },
    });

    if (notificationError) {
      console.error('创建通知失败:', notificationError);
      throw notificationError;
    }

    console.log('信用分减分通知发送成功');

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('发送信用分通知失败:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
