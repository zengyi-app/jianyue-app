import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Task {
  id: string;
  title: string;
  publisher_id: string;
  selected_creator_id: string;
  completed_at: string;
  status: string;
}

interface Rating {
  task_id: string;
  rater_role: string;
}

Deno.serve(async (req) => {
  // 处理 CORS 预检请求
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 创建 Supabase 客户端
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('开始检查需要自动评价的任务...');

    // 1. 查询所有已完成但完成时间超过24小时的任务
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    const { data: completedTasks, error: tasksError } = await supabase
      .from('tasks')
      .select('id, title, publisher_id, selected_creator_id, completed_at, status')
      .eq('status', 'completed')
      .not('completed_at', 'is', null)
      .lt('completed_at', twentyFourHoursAgo);

    if (tasksError) {
      console.error('查询任务失败:', tasksError);
      throw tasksError;
    }

    if (!completedTasks || completedTasks.length === 0) {
      console.log('没有需要自动评价的任务');
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: '没有需要自动评价的任务',
          processed: 0 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`找到 ${completedTasks.length} 个可能需要自动评价的任务`);

    // 2. 检查每个任务的评价情况
    const tasksToRate: Task[] = [];
    
    for (const task of completedTasks as Task[]) {
      // 查询该任务的评价记录
      const { data: ratings, error: ratingsError } = await supabase
        .from('ratings')
        .select('task_id, rater_role')
        .eq('task_id', task.id);

      if (ratingsError) {
        console.error(`查询任务 ${task.id} 的评价失败:`, ratingsError);
        continue;
      }

      // 检查是否缺少评价
      const hasPublisherRating = ratings?.some((r: Rating) => r.rater_role === 'publisher');
      const hasCreatorRating = ratings?.some((r: Rating) => r.rater_role === 'creator');

      if (!hasPublisherRating || !hasCreatorRating) {
        tasksToRate.push(task);
        console.log(`任务 ${task.title} (${task.id}) 需要自动评价`);
        console.log(`  - 发布者评价: ${hasPublisherRating ? '已有' : '缺失'}`);
        console.log(`  - 创作者评价: ${hasCreatorRating ? '已有' : '缺失'}`);
      }
    }

    if (tasksToRate.length === 0) {
      console.log('所有任务都已完成评价');
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: '所有任务都已完成评价',
          processed: 0 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`开始为 ${tasksToRate.length} 个任务添加自动评价...`);

    // 3. 为缺少评价的任务添加5星好评
    const autoRatings = [];
    const affectedUserIds = new Set<string>();

    for (const task of tasksToRate) {
      // 检查是否缺少发布者评价
      const { data: existingPublisherRating } = await supabase
        .from('ratings')
        .select('id')
        .eq('task_id', task.id)
        .eq('rater_role', 'publisher')
        .maybeSingle();

      if (!existingPublisherRating) {
        // 添加发布者对创作者的5星评价
        autoRatings.push({
          task_id: task.id,
          rater_id: task.publisher_id,
          ratee_id: task.selected_creator_id,
          rater_role: 'publisher',
          rating: 5,
          comment: '系统自动评价：任务完成24小时未评价，默认好评',
          is_ontime_delivery: true,
          is_auto_rating: true,
        });
        affectedUserIds.add(task.selected_creator_id);
        console.log(`  添加发布者 -> 创作者的自动评价`);
      }

      // 检查是否缺少创作者评价
      const { data: existingCreatorRating } = await supabase
        .from('ratings')
        .select('id')
        .eq('task_id', task.id)
        .eq('rater_role', 'creator')
        .maybeSingle();

      if (!existingCreatorRating) {
        // 添加创作者对发布者的5星评价
        autoRatings.push({
          task_id: task.id,
          rater_id: task.selected_creator_id,
          ratee_id: task.publisher_id,
          rater_role: 'creator',
          rating: 5,
          comment: '系统自动评价：任务完成24小时未评价，默认好评',
          is_auto_rating: true,
        });
        affectedUserIds.add(task.publisher_id);
        console.log(`  添加创作者 -> 发布者的自动评价`);
      }
    }

    // 4. 批量插入自动评价
    if (autoRatings.length > 0) {
      const { error: insertError } = await supabase
        .from('ratings')
        .insert(autoRatings);

      if (insertError) {
        console.error('插入自动评价失败:', insertError);
        throw insertError;
      }

      console.log(`成功添加 ${autoRatings.length} 条自动评价`);
    }

    // 5. 重新计算受影响用户的信用分
    console.log(`开始重新计算 ${affectedUserIds.size} 个用户的信用分...`);
    
    for (const userId of affectedUserIds) {
      try {
        const { error: calcError } = await supabase.functions.invoke('calculate-credit-score', {
          body: { user_id: userId },
        });

        if (calcError) {
          console.error(`重新计算用户 ${userId} 的信用分失败:`, calcError);
        } else {
          console.log(`  用户 ${userId} 信用分已更新`);
        }
      } catch (error) {
        console.error(`调用信用分计算函数失败:`, error);
      }
    }

    console.log('自动评价处理完成');

    return new Response(
      JSON.stringify({
        success: true,
        message: '自动评价处理完成',
        processed: tasksToRate.length,
        ratingsAdded: autoRatings.length,
        usersAffected: affectedUserIds.size,
        tasks: tasksToRate.map(t => ({
          id: t.id,
          title: t.title,
          completed_at: t.completed_at,
        })),
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('自动评价处理失败:', error);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message || '自动评价处理失败' 
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});
