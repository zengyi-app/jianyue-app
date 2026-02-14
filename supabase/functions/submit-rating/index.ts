// 提交评价并更新信用分
import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SubmitRatingRequest {
  task_id: string;
  ratee_id: string;
  rater_role: 'creator' | 'publisher';
  rating: number; // 1-5
  comment?: string;
  is_ontime_delivery?: boolean; // 发布者标记是否准时交付
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    // 获取当前用户
    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser();

    if (userError || !user) {
      throw new Error('未授权');
    }

    const { task_id, ratee_id, rater_role, rating, comment, is_ontime_delivery }: SubmitRatingRequest = await req.json();

    // 验证评分范围
    if (rating < 1 || rating > 5) {
      throw new Error('评分必须在1-5之间');
    }

    // 检查是否已经评价过
    const { data: existingRating } = await supabaseClient
      .from('ratings')
      .select('id')
      .eq('task_id', task_id)
      .eq('rater_id', user.id)
      .single();

    if (existingRating) {
      throw new Error('您已经评价过该任务');
    }

    // 获取任务信息（用于计算任务权重和判断是否按时）
    const { data: taskData, error: taskError } = await supabaseClient
      .from('tasks')
      .select('weight, created_at, expected_completion_hours, work_submitted_at, selected_creator_id')
      .eq('id', task_id)
      .single();

    console.log('[任务信息查询]', {
      task_id,
      taskData,
      taskError,
      hasTaskData: !!taskData,
    });

    if (taskError) {
      console.error('获取任务信息失败:', taskError);
    }

    const taskWeight = taskData?.weight || 1.0;

    // 判断是否实际超时（仅针对创作者）
    // 新逻辑：使用选中创作者的时间作为任务开始时间
    let actuallyLate = false;
    if (rater_role === 'publisher' && taskData) {
      const { expected_completion_hours, work_submitted_at, selected_creator_id } = taskData;
      
      console.log('[按时判定] 开始判断', {
        rater_role,
        selected_creator_id,
        work_submitted_at,
        expected_completion_hours,
        hasSelectedCreator: !!selected_creator_id,
        hasWorkSubmitted: !!work_submitted_at,
        hasExpectedHours: !!expected_completion_hours && expected_completion_hours > 0,
      });
      
      // 只有当任务有选中的创作者且创作者提交了作品时才判断
      // 注意：expected_completion_hours必须大于0
      if (selected_creator_id && work_submitted_at && expected_completion_hours && expected_completion_hours > 0) {
        // 从task_status_history表中获取任务开始时间（选中创作者的时间）
        const { data: statusHistory, error: historyError } = await supabaseClient
          .from('task_status_history')
          .select('created_at')
          .eq('task_id', task_id)
          .eq('to_status', 'in_progress')
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        
        if (historyError) {
          console.error('[按时判定] 获取任务开始时间失败:', historyError);
        }
        
        const taskStartTime = statusHistory?.created_at;
        
        if (taskStartTime) {
          // 计算约定完成时间 = 任务开始时间（选中创作者时间） + 约定完成小时数
          const startTime = new Date(taskStartTime).getTime();
          const expectedCompletionTime = startTime + (expected_completion_hours * 60 * 60 * 1000);
          const submittedTime = new Date(work_submitted_at).getTime();
          
          // 如果提交时间 > 约定完成时间，则实际超时
          actuallyLate = submittedTime > expectedCompletionTime;
          
          console.log('[按时判定] 计算结果', {
            taskStartTime,
            expected_completion_hours,
            work_submitted_at,
            startTime,
            expectedCompletionTime,
            submittedTime,
            startDate: new Date(startTime).toISOString(),
            expectedCompletionDate: new Date(expectedCompletionTime).toISOString(),
            submittedDate: new Date(submittedTime).toISOString(),
            actuallyLate,
            timeDiff: submittedTime - expectedCompletionTime,
            timeDiffHours: (submittedTime - expectedCompletionTime) / (60 * 60 * 1000),
          });
        } else {
          console.warn('[按时判定] 未找到任务开始时间，默认判定为按时');
        }
      } else {
        console.log('[按时判定] 跳过判断，缺少必要字段，默认按时', {
          missingFields: {
            selected_creator_id: !selected_creator_id,
            work_submitted_at: !work_submitted_at,
            expected_completion_hours: !expected_completion_hours || expected_completion_hours <= 0,
          }
        });
      }
    } else {
      console.log('[按时判定] 跳过判断，默认按时', {
        reason: rater_role !== 'publisher' ? '评价者不是发布者' : '任务数据不存在',
        rater_role,
        hasTaskData: !!taskData,
      });
    }

    // 最终的按时交付判定（新逻辑）：
    // 默认按时，只有当以下两个条件同时满足时才判定为未按时：
    // 1. 系统判定实际超时（actuallyLate = true）
    // 2. 发布者没有勾选"准时提交"（is_ontime_delivery !== true）
    // 
    // 换句话说：
    // - 系统判定按时 → 按时
    // - 系统判定超时但发布者勾选了 → 按时
    // - 系统判定超时且发布者没有勾选 → 未按时
    const finalOntimeDelivery = !actuallyLate || (is_ontime_delivery === true);
    
    console.log('[按时判定] 最终结果', {
      actuallyLate,
      is_ontime_delivery,
      finalOntimeDelivery,
      logic: !actuallyLate ? '系统判定按时' : (is_ontime_delivery === true ? '系统判定超时但发布者标记为按时' : '系统判定超时且发布者未标记，判定为未按时'),
    });

    // 如果是发布者评价，更新任务的final_ontime_status字段
    if (rater_role === 'publisher') {
      const { error: updateTaskError } = await supabaseClient
        .from('tasks')
        .update({ final_ontime_status: finalOntimeDelivery })
        .eq('id', task_id);
      
      if (updateTaskError) {
        console.error('[按时判定] 更新任务final_ontime_status失败:', updateTaskError);
      } else {
        console.log('[按时判定] 已更新任务final_ontime_status:', finalOntimeDelivery);
      }
    }

    // 创建评价记录
    const { data: newRating, error: ratingError } = await supabaseClient
      .from('ratings')
      .insert({
        task_id,
        rater_id: user.id,
        ratee_id,
        rater_role,
        rating,
        comment,
        is_ontime_delivery: rater_role === 'publisher' ? finalOntimeDelivery : null, // 使用最终判定结果
      })
      .select()
      .single();

    if (ratingError) throw ratingError;

    // 调用新的信用分更新函数
    // 好评（4-5星）加分，差评（1-2星）扣分
    let actionType = '';
    if (rating >= 4) {
      actionType = 'good_rating';
    } else if (rating <= 2) {
      actionType = 'bad_rating';
    }

    // 推断被评价者的角色：如果评价者是creator，被评价者就是publisher，反之亦然
    const rateeRole = rater_role === 'creator' ? 'publisher' : 'creator';

    if (actionType) {
      const { error: creditError } = await supabaseClient.functions.invoke(
        'update-credit-score',
        {
          body: {
            user_id: ratee_id,
            task_id,
            user_role: rateeRole, // 添加被评价者角色
            action_type: actionType,
            task_weight: taskWeight,
            description: `收到${rating}星评价`,
          },
        }
      );

      if (creditError) {
        console.error('更新信用分失败:', creditError);
      }
    }

    // 如果是发布者评价创作者，且最终判定为按时交付，额外加分
    if (rater_role === 'publisher' && finalOntimeDelivery) {
      const { error: ontimeError } = await supabaseClient.functions.invoke(
        'update-credit-score',
        {
          body: {
            user_id: ratee_id,
            task_id,
            user_role: 'creator', // 按时交付只针对创作者
            action_type: 'ontime_delivery',
            task_weight: taskWeight,
            description: !actuallyLate ? '按时交付（系统判定）' : '按时交付（发布者标记）',
          },
        }
      );

      if (ontimeError) {
        console.error('更新按时交付信用分失败:', ontimeError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        rating: newRating,
        debug: {
          actuallyLate,
          is_ontime_delivery_param: is_ontime_delivery,
          finalOntimeDelivery,
          taskData: taskData ? {
            created_at: taskData.created_at,
            expected_completion_hours: taskData.expected_completion_hours,
            work_submitted_at: taskData.work_submitted_at,
            selected_creator_id: taskData.selected_creator_id,
          } : null,
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('提交评价失败:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
