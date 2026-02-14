import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CreditChangeParams {
  user_id: string;
  task_id: string;
  user_role: 'creator' | 'publisher'; // 被评价者的角色
  action_type: string;
  task_weight: number;
  description?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { user_id, task_id, user_role, action_type, task_weight, description } = await req.json() as CreditChangeParams;

    console.log(`处理信用分变动: user_id=${user_id}, user_role=${user_role}, action_type=${action_type}, task_weight=${task_weight}`);

    // 1. 获取用户当前信用分数据
    const { data: creditData, error: creditError } = await supabase
      .from('credit_scores')
      .select('*')
      .eq('user_id', user_id)
      .single();

    if (creditError) throw creditError;

    // 2. 根据角色选择要更新的信用分字段
    const scoreField = user_role === 'creator' ? 'creator_score' : 'publisher_score';
    const currentScore = creditData[scoreField] || 80;

    console.log(`当前${user_role}信用分: ${currentScore}`);

    // 3. 计算分数变动（简化版：好评+2分，差评-5分，按时交付+1分）
    let scoreChange = 0;
    if (action_type === 'good_rating') {
      scoreChange = 2;
    } else if (action_type === 'bad_rating') {
      scoreChange = -5;
    } else if (action_type === 'ontime_delivery') {
      scoreChange = 1;
    }

    const newScore = Math.max(0, Math.min(100, currentScore + scoreChange));

    console.log(`分数变动: ${scoreChange}, 新信用分: ${newScore}`);

    // 4. 统计该角色的任务数据（修正：排除匹配前取消的任务）
    let taskStats: any = {};
    
    if (user_role === 'creator') {
      // 创作者统计
      const { data: creatorRatings } = await supabase
        .from('ratings')
        .select('rating, is_ontime_delivery')
        .eq('ratee_id', user_id)
        .eq('rater_role', 'publisher'); // 发布者评价创作者
      
      // 修正：统计创作者接取和完成的任务数（排除匹配前取消）
      // 只统计selected_creator_id = user_id的任务（即已匹配的任务）
      const { data: matchedTasks } = await supabase
        .from('tasks')
        .select('status, final_ontime_status')
        .eq('selected_creator_id', user_id);
      
      const totalTasksTaken = matchedTasks?.length || 0;
      const totalTasksCompleted = matchedTasks?.filter(t => t.status === 'completed').length || 0;
      
      // 修正：使用final_ontime_status计算按时率（发布者最终裁定）
      const ontimeDeliveries = matchedTasks?.filter(t => 
        t.status === 'completed' && t.final_ontime_status === true
      ).length || 0;
      
      const totalRatings = creatorRatings?.length || 0;
      const goodRatings = creatorRatings?.filter(r => r.rating >= 4).length || 0;
      const badRatings = creatorRatings?.filter(r => r.rating <= 2).length || 0;
      
      taskStats = {
        creator_rating_rate: totalRatings > 0 ? (goodRatings / totalRatings * 100).toFixed(2) : '0.00',
        creator_ontime_rate: totalTasksCompleted > 0 ? (ontimeDeliveries / totalTasksCompleted * 100).toFixed(2) : '0.00',
        creator_completion_rate: totalTasksTaken > 0 ? (totalTasksCompleted / totalTasksTaken * 100).toFixed(2) : '0.00',
        total_tasks_taken: totalTasksTaken,
        total_tasks_completed: totalTasksCompleted,
        creator_good_reviews: goodRatings,
        creator_bad_reviews: badRatings,
      };
      
      console.log('[创作者统计] 排除匹配前取消的任务，使用final_ontime_status计算按时率', {
        totalTasksTaken,
        totalTasksCompleted,
        ontimeDeliveries,
        completion_rate: taskStats.creator_completion_rate,
        ontime_rate: taskStats.creator_ontime_rate,
      });
    } else {
      // 发布者统计
      const { data: publisherRatings } = await supabase
        .from('ratings')
        .select('rating')
        .eq('ratee_id', user_id)
        .eq('rater_role', 'creator'); // 创作者评价发布者
      
      // 修正：统计发布者发布和完成的任务数（排除匹配前取消）
      // 只统计selected_creator_id不为空的任务（即已匹配的任务）
      const { data: matchedTasks } = await supabase
        .from('tasks')
        .select('status')
        .eq('publisher_id', user_id)
        .not('selected_creator_id', 'is', null);
      
      const totalTasksPublished = matchedTasks?.length || 0;
      const totalTasksCompleted = matchedTasks?.filter(t => t.status === 'completed').length || 0;
      
      const totalRatings = publisherRatings?.length || 0;
      const goodRatings = publisherRatings?.filter(r => r.rating >= 4).length || 0;
      const badRatings = publisherRatings?.filter(r => r.rating <= 2).length || 0;
      
      taskStats = {
        publisher_rating_rate: totalRatings > 0 ? (goodRatings / totalRatings * 100).toFixed(2) : '0.00',
        publisher_completion_rate: totalTasksPublished > 0 ? (totalTasksCompleted / totalTasksPublished * 100).toFixed(2) : '0.00',
        total_tasks_published: totalTasksPublished,
        publisher_good_reviews: goodRatings,
        publisher_bad_reviews: badRatings,
      };
      
      console.log('[发布者统计] 排除匹配前取消的任务', {
        totalTasksPublished,
        totalTasksCompleted,
        completion_rate: taskStats.publisher_completion_rate,
      });
    }

    // 5. 更新信用分
    const updateData: any = {
      [scoreField]: newScore,
      ...taskStats,
      last_active_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    console.log('更新数据:', updateData);

    const { error: updateError } = await supabase
      .from('credit_scores')
      .update(updateData)
      .eq('user_id', user_id);

    if (updateError) {
      console.error('更新信用分失败:', updateError);
      throw updateError;
    }

    // 6. 记录信用分变动历史
    const { error: historyError } = await supabase
      .from('credit_history')
      .insert({
        user_id,
        task_id,
        action_type,
        task_weight,
        base_score_change: scoreChange,
        adjustment_factor: 1.0,
        actual_score_change: scoreChange,
        score_before: currentScore,
        score_after: newScore,
        description: description || `${user_role} ${action_type}: ${scoreChange > 0 ? '+' : ''}${scoreChange}分`,
      });

    if (historyError) {
      console.error('记录信用分历史失败:', historyError);
    }

    console.log('信用分更新成功');

    return new Response(
      JSON.stringify({ 
        success: true, 
        new_score: newScore,
        role: user_role,
        score_change: scoreChange,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('处理失败:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
