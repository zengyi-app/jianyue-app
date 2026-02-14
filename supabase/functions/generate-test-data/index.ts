// 生成测试数据的Edge Function
import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// 任务标题模板
const TASK_TITLES = [
  '企业宣传片制作',
  '产品介绍视频',
  '品牌故事短视频',
  '电商产品展示视频',
  '淘宝主图视频',
  '抖音带货短视频',
  '美食探店Vlog',
  '旅游风景短视频',
  '生活日常记录',
  '才艺展示视频',
  '教程讲解视频',
  '活动现场记录',
  '企业年会视频',
  '产品评测视频',
  '开箱视频制作',
  '口播视频录制',
  '剧情短视频',
  '搞笑段子视频',
  '知识科普视频',
  '技能分享视频',
];

// 任务描述模板
const TASK_DESCRIPTIONS = [
  '需要制作一个高质量的视频，要求画面清晰，剪辑流畅。',
  '希望能够突出产品特点，吸引目标用户。',
  '需要有创意的表现形式，能够引起观众共鸣。',
  '要求专业的拍摄和后期制作，展现品牌形象。',
  '希望视频节奏明快，适合在短视频平台传播。',
  '需要加入字幕和背景音乐，整体风格要统一。',
  '要求真实自然，不要过度修饰。',
  '希望能够讲好故事，有情感共鸣。',
  '需要突出重点信息，简洁明了。',
  '要求画面精美，色彩搭配和谐。',
];

// 专区类型及其预算范围
const ZONE_CONFIGS = [
  { type: 'enterprise', name: '企业专区', minBudget: 800, maxBudget: 2000 },
  { type: 'ecommerce', name: '电商专区', minBudget: 300, maxBudget: 1000 },
  { type: 'short_video', name: '短视频专区', minBudget: 200, maxBudget: 800 },
  { type: 'budget', name: '百元专区', minBudget: 50, maxBudget: 150 },
  { type: 'free', name: '免费专区', minBudget: 0, maxBudget: 50 },
];

// 随机选择数组元素
function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// 随机整数
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 随机评分（1-5星）
function randomRating(): number {
  // 70%概率4-5星，20%概率3星，10%概率1-2星
  const rand = Math.random();
  if (rand < 0.7) return randomInt(4, 5);
  if (rand < 0.9) return 3;
  return randomInt(1, 2);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('开始生成测试数据...');

    // ========== 第一步：清空所有历史数据 ==========
    console.log('步骤1: 清空历史数据...');

    // 清空任务相关表
    await supabase.from('task_applications').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('tasks').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // 清空通知
    await supabase.from('notifications').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // 清空徽章数据
    await supabase.from('badge_exp_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('badge_professional').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('badge_community').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // 清空信用分历史
    await supabase.from('credit_score_history').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    console.log('历史数据清空完成');

    // ========== 第二步：重置所有用户状态 ==========
    console.log('步骤2: 重置用户状态...');

    const { data: users, error: usersError } = await supabase
      .from('profiles')
      .select('id')
      .limit(100);

    if (usersError) throw usersError;
    if (!users || users.length === 0) {
      throw new Error('没有找到用户');
    }

    console.log(`找到 ${users.length} 个用户`);

    // 重置所有用户的信用数据
    await supabase
      .from('profiles')
      .update({
        creator_rating: 80,
        creator_total_tasks: 0,
        creator_completed_tasks: 0,
        creator_completion_rate: 0,
        creator_ontime_rate: 0,
        creator_good_review_rate: 0,
        publisher_rating: 80,
        publisher_total_tasks: 0,
        publisher_completed_tasks: 0,
        publisher_completion_rate: 0,
        publisher_good_review_rate: 0,
        current_tasks_count: 0,
      })
      .neq('id', '00000000-0000-0000-0000-000000000000');

    console.log('用户状态重置完成');

    // ========== 第三步：生成随机任务 ==========
    const TASK_COUNT = 20;
    console.log(`步骤3: 生成 ${TASK_COUNT} 个随机任务...`);

    const createdTasks = [];

    for (let i = 0; i < TASK_COUNT; i++) {
      // 随机选择发布者
      const publisher = randomChoice(users);
      
      // 随机选择专区
      const zoneConfig = randomChoice(ZONE_CONFIGS);
      
      // 随机预算
      const budget = randomInt(zoneConfig.minBudget, zoneConfig.maxBudget);
      
      // 随机标题和描述
      const title = randomChoice(TASK_TITLES);
      const description = randomChoice(TASK_DESCRIPTIONS);
      
      // 创建任务
      const { data: task, error: taskError } = await supabase
        .from('tasks')
        .insert({
          publisher_id: publisher.id,
          title: `${title} ${i + 1}`,
          description,
          budget,
          zone_type: zoneConfig.type,
          deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7天后
          status: 'completed', // 直接设置为已完成
        })
        .select()
        .single();

      if (taskError) {
        console.error(`创建任务失败:`, taskError);
        continue;
      }

      console.log(`创建任务 ${i + 1}/${TASK_COUNT}: ${task.title}`);
      createdTasks.push(task);
    }

    console.log(`成功创建 ${createdTasks.length} 个任务`);

    // ========== 第四步：模拟任务流程 ==========
    console.log('步骤4: 模拟任务流程（申请、匹配、完成、评价）...');

    for (const task of createdTasks) {
      // 随机选择3-8个创作者申请
      const applicantCount = randomInt(3, 8);
      const applicants = [];
      
      // 确保申请者不是发布者
      const availableCreators = users.filter(u => u.id !== task.publisher_id);
      
      for (let j = 0; j < applicantCount && j < availableCreators.length; j++) {
        const creator = availableCreators[j];
        applicants.push(creator);
      }

      // 随机选择一个创作者被选中
      const selectedCreator = randomChoice(applicants);

      // 创建任务申请记录（只为被选中的创作者创建）
      const { data: application, error: appError } = await supabase
        .from('task_applications')
        .insert({
          task_id: task.id,
          creator_id: selectedCreator.id,
          introduction: '我有丰富的视频制作经验，可以高质量完成任务。',
          status: 'accepted',
        })
        .select()
        .single();

      if (appError) {
        console.error(`创建申请失败:`, appError);
        continue;
      }

      // 更新任务状态
      await supabase
        .from('tasks')
        .update({
          selected_creator_id: selectedCreator.id,
          status: 'completed',
        })
        .eq('id', task.id);

      // 随机评分
      const creatorRating = randomRating();
      const publisherRating = randomRating();

      // 创建评价记录（直接插入到tasks表）
      await supabase
        .from('tasks')
        .update({
          creator_rating: creatorRating,
          publisher_rating: publisherRating,
          creator_review: '合作愉快，期待下次合作！',
          publisher_review: '创作者很专业，作品质量很高！',
        })
        .eq('id', task.id);

      console.log(`任务 ${task.title} 完成，创作者评分: ${creatorRating}星，发布者评分: ${publisherRating}星`);

      // 调用update-credit-score更新信用分
      try {
        const { error: creditError } = await supabase.functions.invoke('update-credit-score', {
          body: {
            user_id: selectedCreator.id,
            role: 'creator',
            task_id: task.id,
            rating: creatorRating,
            is_completed: true,
            is_ontime: Math.random() > 0.2, // 80%按时完成
          },
        });

        if (creditError) {
          console.error('更新创作者信用分失败:', creditError);
        }

        const { error: publisherCreditError } = await supabase.functions.invoke('update-credit-score', {
          body: {
            user_id: task.publisher_id,
            role: 'publisher',
            task_id: task.id,
            rating: publisherRating,
            is_completed: true,
          },
        });

        if (publisherCreditError) {
          console.error('更新发布者信用分失败:', publisherCreditError);
        }
      } catch (error) {
        console.error('调用update-credit-score失败:', error);
      }

      // 调用update-badge-exp更新徽章经验值
      try {
        // 计算任务权重
        const M = 1 + Math.log10(task.budget / 150);
        
        // 获取专区调节系数
        const { data: multiplierData } = await supabase
          .from('badge_zone_multiplier')
          .select('multiplier')
          .eq('zone_type', task.zone_type)
          .single();

        const Z = multiplierData?.multiplier || 1.0;
        const taskWeight = M * Z;

        const { error: badgeError } = await supabase.functions.invoke('update-badge-exp', {
          body: {
            user_id: selectedCreator.id,
            task_id: task.id,
            zone_type: task.zone_type,
            task_weight: taskWeight,
          },
        });

        if (badgeError) {
          console.error('更新徽章经验值失败:', badgeError);
        }
      } catch (error) {
        console.error('调用update-badge-exp失败:', error);
      }
    }

    console.log('测试数据生成完成！');

    return new Response(
      JSON.stringify({
        success: true,
        message: `成功生成 ${createdTasks.length} 个任务的测试数据`,
        stats: {
          users: users.length,
          tasks: createdTasks.length,
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error) {
    console.error('生成测试数据失败:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
