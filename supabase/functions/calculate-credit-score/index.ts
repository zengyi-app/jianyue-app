// 计算用户信用分
import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CalculateCreditScoreRequest {
  user_id: string;
}

// 判断是否为好评
function isGoodRating(rating: number): boolean {
  return rating >= 4;
}

// 判断是否为差评
function isBadRating(rating: number): boolean {
  return rating <= 2;
}

// 计算任务数因子
function getTaskCountFactor(completedTasks: number): number {
  return Math.min(1, completedTasks / 10);
}

// 计算创作者综合分
function calculateCreatorScore(
  completionRate: number,
  ontimeRate: number,
  ratingRate: number,
  completedTasks: number,
  penalties: number = 0
): number {
  const BASE_SCORE = 80;
  const BASE_COMPLETION_RATE = 80;
  const BASE_ONTIME_RATE = 85;
  const BASE_RATING_RATE = 80;

  const taskFactor = getTaskCountFactor(completedTasks);

  const completionContribution = (completionRate - BASE_COMPLETION_RATE) * 0.4 * taskFactor;
  const ontimeContribution = (ontimeRate - BASE_ONTIME_RATE) * 0.3 * taskFactor;
  const ratingContribution = (ratingRate - BASE_RATING_RATE) * 0.3 * taskFactor;

  const score = BASE_SCORE + completionContribution + ontimeContribution + ratingContribution - penalties;

  return Math.round(Math.max(0, Math.min(100, score)));
}

// 计算发布者综合分
function calculatePublisherScore(
  completionRate: number,
  ratingRate: number,
  completedTasks: number,
  penalties: number = 0
): number {
  const BASE_SCORE = 80;
  const BASE_COMPLETION_RATE = 80;
  const BASE_RATING_RATE = 80;

  const taskFactor = getTaskCountFactor(completedTasks);

  const completionContribution = (completionRate - BASE_COMPLETION_RATE) * 0.6 * taskFactor;
  const ratingContribution = (ratingRate - BASE_RATING_RATE) * 0.4 * taskFactor;

  const score = BASE_SCORE + completionContribution + ratingContribution - penalties;

  return Math.round(Math.max(0, Math.min(100, score)));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { user_id }: CalculateCreditScoreRequest = await req.json();

    if (!user_id) {
      throw new Error('缺少 user_id 参数');
    }

    // 1. 获取作为创作者的任务统计（包含任务权重）
    const { data: creatorTasks, error: creatorTasksError } = await supabaseClient
      .from('task_applications')
      .select(`
        id, 
        task_id, 
        status, 
        created_at,
        tasks!inner(id, status, deadline, work_submitted_at, budget, zone_type, task_weight)
      `)
      .eq('creator_id', user_id);

    if (creatorTasksError) throw creatorTasksError;

    // 只计算被选中的任务（accepted），不包括被拒绝的申请
    const acceptedApplications = creatorTasks?.filter((app: any) => app.status === 'accepted') || [];
    const totalTasksTaken = acceptedApplications.length; // 任务数量（保留用于显示）
    
    // 计算接取任务的总权重
    const totalTaskWeightTaken = acceptedApplications.reduce((sum: number, app: any) => {
      return sum + (app.tasks?.task_weight || 1.0);
    }, 0);

    // 获取已完成的任务（需要检查任务状态）
    const completedCreatorTasks = acceptedApplications
      .filter((app: any) => app.tasks?.status === 'completed')
      .map((app: any) => app.tasks);

    const totalCreatorCompleted = completedCreatorTasks.length; // 任务数量（保留用于显示）
    
    // 计算完成任务的总权重
    const totalTaskWeightCompleted = completedCreatorTasks.reduce((sum: number, task: any) => {
      return sum + (task.task_weight || 1.0);
    }, 0);

    // 计算按时完成的任务（加权）
    let ontimeCreatorTasks = [];
    let totalOntimeTaskWeight = 0;

    if (completedCreatorTasks.length > 0) {
      const taskIds = completedCreatorTasks.map((t: any) => t.id);
      
      // 获取发布者对这些任务的评价（检查是否标记为准时）
      const { data: publisherRatingsForOntime } = await supabaseClient
        .from('ratings')
        .select('task_id, is_ontime_delivery')
        .in('task_id', taskIds)
        .eq('rater_role', 'publisher');

      const ontimeMarkedTasks = new Set(
        publisherRatingsForOntime
          ?.filter(r => r.is_ontime_delivery === true)
          .map(r => r.task_id) || []
      );

      ontimeCreatorTasks = completedCreatorTasks.filter((task: any) => {
        // 维度1：在约定时间内提交
        const submittedOnTime = task.work_submitted_at && 
          new Date(task.work_submitted_at) <= new Date(task.deadline);
        
        // 维度2：发布者标记为准时
        const markedOnTime = ontimeMarkedTasks.has(task.id);
        
        return submittedOnTime || markedOnTime;
      });

      // 计算按时完成任务的总权重
      totalOntimeTaskWeight = ontimeCreatorTasks.reduce((sum: number, task: any) => {
        return sum + (task.task_weight || 1.0);
      }, 0);
    }

    // 2. 获取作为创作者收到的评价（加权好评率）
    const { data: creatorRatings, error: creatorRatingsError } = await supabaseClient
      .from('ratings')
      .select(`
        rating,
        task_id,
        tasks!inner(task_weight)
      `)
      .eq('ratee_id', user_id)
      .eq('rater_role', 'publisher');

    if (creatorRatingsError) throw creatorRatingsError;

    const creatorGoodRatings = creatorRatings?.filter((r: any) => isGoodRating(r.rating)) || [];
    const creatorBadRatings = creatorRatings?.filter((r: any) => isBadRating(r.rating)) || [];

    // 计算好评任务的总权重
    const totalGoodRatingWeight = creatorGoodRatings.reduce((sum: number, r: any) => {
      return sum + (r.tasks?.task_weight || 1.0);
    }, 0);

    // 3. 获取作为发布者的任务统计（包含任务权重）
    const { data: publisherTasks, error: publisherTasksError } = await supabaseClient
      .from('tasks')
      .select('id, status, task_weight')
      .eq('publisher_id', user_id);

    if (publisherTasksError) throw publisherTasksError;

    const totalTasksPublished = publisherTasks?.length || 0;
    const completedPublisherTasks = publisherTasks?.filter((task: any) => task.status === 'completed') || [];
    const totalPublisherCompleted = completedPublisherTasks.length;

    // 计算发布任务的总权重
    const totalTaskWeightPublished = publisherTasks?.reduce((sum: number, task: any) => {
      return sum + (task.task_weight || 1.0);
    }, 0) || 0;

    // 计算完成任务的总权重
    const totalPublisherCompletedWeight = completedPublisherTasks.reduce((sum: number, task: any) => {
      return sum + (task.task_weight || 1.0);
    }, 0);

    // 4. 获取作为发布者收到的评价（加权好评率）
    const { data: publisherRatings, error: publisherRatingsError } = await supabaseClient
      .from('ratings')
      .select(`
        rating,
        task_id,
        tasks!inner(task_weight)
      `)
      .eq('ratee_id', user_id)
      .eq('rater_role', 'creator');

    if (publisherRatingsError) throw publisherRatingsError;

    const publisherGoodRatings = publisherRatings?.filter((r: any) => isGoodRating(r.rating)) || [];

    // 计算发布者好评任务的总权重
    const totalPublisherGoodRatingWeight = publisherGoodRatings.reduce((sum: number, r: any) => {
      return sum + (r.tasks?.task_weight || 1.0);
    }, 0);

    // 5. 计算各项指标（保留原有的简单计数，用于显示）
    const creatorCompletionRate = totalTasksTaken > 0 ? (totalCreatorCompleted / totalTasksTaken) * 100 : 0;
    const creatorOntimeRate = totalCreatorCompleted > 0 ? (ontimeCreatorTasks.length / totalCreatorCompleted) * 100 : 0;
    const creatorRatingRate = totalCreatorCompleted > 0 ? (creatorGoodRatings.length / totalCreatorCompleted) * 100 : 0;

    const publisherCompletionRate = totalTasksPublished > 0 ? (totalPublisherCompleted / totalTasksPublished) * 100 : 0;
    const publisherRatingRate = totalPublisherCompleted > 0 ? (publisherGoodRatings.length / totalPublisherCompleted) * 100 : 0;

    // 6. 计算加权指标（用于信用分计算）
    const weightedCreatorCompletionRate = totalTaskWeightTaken > 0 
      ? (totalTaskWeightCompleted / totalTaskWeightTaken) * 100 
      : 0;
    
    const weightedCreatorOntimeRate = totalTaskWeightCompleted > 0 
      ? (totalOntimeTaskWeight / totalTaskWeightCompleted) * 100 
      : 0;
    
    const weightedCreatorRatingRate = totalTaskWeightCompleted > 0 
      ? (totalGoodRatingWeight / totalTaskWeightCompleted) * 100 
      : 0;

    const weightedPublisherCompletionRate = totalTaskWeightPublished > 0 
      ? (totalPublisherCompletedWeight / totalTaskWeightPublished) * 100 
      : 0;
    
    const weightedPublisherRatingRate = totalPublisherCompletedWeight > 0 
      ? (totalPublisherGoodRatingWeight / totalPublisherCompletedWeight) * 100 
      : 0;

    // 7. 计算惩罚分数
    let penalties = 0;
    creatorBadRatings.forEach((r: any) => {
      if (r.rating === 1) penalties += 5;
      if (r.rating === 2) penalties += 2;
    });

    // 超时惩罚
    const overtimeCount = totalCreatorCompleted - ontimeCreatorTasks.length;
    penalties += overtimeCount * 3;

    // 8. 分别计算创作者和发布者的独立信用分（使用加权比率）
    let creatorScore = 80; // 创作者默认分数
    let publisherScore = 80; // 发布者默认分数

    // 计算创作者信用分（使用加权比率，独立计算，不受发布者影响）
    if (totalCreatorCompleted > 0) {
      creatorScore = calculateCreatorScore(
        weightedCreatorCompletionRate,  // 使用加权完成率
        weightedCreatorOntimeRate,      // 使用加权按时率
        weightedCreatorRatingRate,      // 使用加权好评率
        totalCreatorCompleted,
        penalties
      );
    }

    // 计算发布者信用分（使用加权比率，独立计算，不受创作者影响）
    if (totalPublisherCompleted > 0) {
      publisherScore = calculatePublisherScore(
        weightedPublisherCompletionRate,  // 使用加权完成率
        weightedPublisherRatingRate,      // 使用加权好评率
        totalPublisherCompleted,
        0 // 发布者暂不计算惩罚
      );
    }

    // 9. 更新或插入信用分记录
    const creditScoreData = {
      user_id,
      creator_score: creatorScore, // 创作者独立信用分
      publisher_score: publisherScore, // 发布者独立信用分
      creator_completion_rate: Math.round(creatorCompletionRate * 100) / 100,
      creator_ontime_rate: Math.round(creatorOntimeRate * 100) / 100,
      creator_rating_rate: Math.round(creatorRatingRate * 100) / 100,
      weighted_creator_completion_rate: Math.round(weightedCreatorCompletionRate * 100) / 100,
      weighted_creator_ontime_rate: Math.round(weightedCreatorOntimeRate * 100) / 100,
      weighted_creator_rating_rate: Math.round(weightedCreatorRatingRate * 100) / 100,
      publisher_completion_rate: Math.round(publisherCompletionRate * 100) / 100,
      publisher_rating_rate: Math.round(publisherRatingRate * 100) / 100,
      weighted_publisher_completion_rate: Math.round(weightedPublisherCompletionRate * 100) / 100,
      weighted_publisher_rating_rate: Math.round(weightedPublisherRatingRate * 100) / 100,
      total_tasks_taken: totalTasksTaken,
      total_tasks_completed: totalCreatorCompleted,
      total_tasks_published: totalTasksPublished,
      total_task_weight_taken: Math.round(totalTaskWeightTaken * 100) / 100,
      total_task_weight_completed: Math.round(totalTaskWeightCompleted * 100) / 100,
      total_task_weight_published: Math.round(totalTaskWeightPublished * 100) / 100,
      total_good_ratings: creatorGoodRatings.length + publisherGoodRatings.length,
      total_bad_ratings: creatorBadRatings.length,
      consecutive_good_ratings: 0, // TODO: 实现连续好评计算
      consecutive_ontime_deliveries: 0, // TODO: 实现连续按时交付计算
      updated_at: new Date().toISOString(),
    };

    const { data: creditScore, error: creditScoreError } = await supabaseClient
      .from('credit_scores')
      .upsert(creditScoreData, { onConflict: 'user_id' })
      .select()
      .single();

    if (creditScoreError) throw creditScoreError;

    return new Response(
      JSON.stringify({
        success: true,
        credit_score: creditScore,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('计算信用分失败:', error);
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
