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

    const { user_id, task_id, zone_type, task_weight } = await req.json();

    console.log('更新徽章经验值:', { user_id, task_id, zone_type, task_weight });

    // 1. 判断专区类型和徽章轨道
    const professionalZones = ['enterprise', 'ecommerce', 'short_video'];
    const communityZones = ['budget', 'free'];
    
    let badgeTrack: string;
    let tableName: string;
    
    if (professionalZones.includes(zone_type)) {
      badgeTrack = 'professional';
      tableName = 'badge_professional';
    } else if (communityZones.includes(zone_type)) {
      badgeTrack = 'community';
      tableName = 'badge_community';
    } else {
      console.log('未知的专区类型:', zone_type);
      return new Response(
        JSON.stringify({ success: false, error: '未知的专区类型' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
      );
    }

    console.log('徽章轨道:', badgeTrack, '表名:', tableName);

    // 2. 获取专区调节系数
    const { data: multiplierData, error: multiplierError } = await supabase
      .from('badge_zone_multiplier')
      .select('multiplier')
      .eq('zone_type', zone_type)
      .single();

    if (multiplierError) {
      console.error('获取专区系数失败:', multiplierError);
      throw multiplierError;
    }

    const zoneMultiplier = multiplierData.multiplier;
    console.log('专区系数:', zoneMultiplier);

    // 3. 计算获得的经验值
    const expGained = task_weight * zoneMultiplier;
    console.log('获得经验值:', expGained);

    // 4. 查询或创建用户徽章记录
    const { data: existingBadge, error: queryError } = await supabase
      .from(tableName)
      .select('*')
      .eq('user_id', user_id)
      .eq('zone_type', zone_type)
      .maybeSingle();

    if (queryError) {
      console.error('查询徽章记录失败:', queryError);
      throw queryError;
    }

    let currentExp = 0;
    let currentLevel = 1;
    let levelBefore = 1;

    if (existingBadge) {
      currentExp = parseFloat(existingBadge.total_exp);
      currentLevel = existingBadge.current_level;
      levelBefore = currentLevel;
      console.log('现有徽章记录:', { currentExp, currentLevel });
    } else {
      console.log('创建新的徽章记录');
    }

    // 5. 累加经验值
    const newTotalExp = currentExp + expGained;
    console.log('新的总经验值:', newTotalExp);

    // 6. 获取等级配置，判断新等级
    const { data: levelConfigs, error: configError } = await supabase
      .from('badge_config')
      .select('*')
      .eq('badge_track', badgeTrack)
      .order('level', { ascending: true });

    if (configError) {
      console.error('获取等级配置失败:', configError);
      throw configError;
    }

    let newLevel = 1;
    for (const config of levelConfigs) {
      if (newTotalExp >= parseFloat(config.exp_threshold)) {
        newLevel = config.level;
      } else {
        break;
      }
    }

    console.log('新等级:', newLevel, '原等级:', levelBefore);

    // 7. 使用upsert操作更新或插入徽章记录（原子性操作，防止并发重复）
    const { error: upsertError } = await supabase
      .from(tableName)
      .upsert({
        user_id,
        zone_type,
        total_exp: newTotalExp,
        current_level: newLevel,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,zone_type',  // 指定冲突检测字段
        ignoreDuplicates: false,  // 不忽略重复，而是更新
      });

    if (upsertError) {
      console.error('更新徽章记录失败:', upsertError);
      throw upsertError;
    }

    console.log('徽章记录更新成功（使用upsert）');

    // 8. 记录经验值历史
    const { error: historyError } = await supabase
      .from('badge_exp_history')
      .insert({
        user_id,
        task_id,
        badge_track: badgeTrack,
        zone_type,
        exp_gained: expGained,
        task_weight,
        level_before: levelBefore,
        level_after: newLevel,
        total_exp_after: newTotalExp,
      });

    if (historyError) {
      console.error('记录经验值历史失败:', historyError);
      // 历史记录失败不影响主流程
    }

    // 9. 如果等级提升或首次点亮，发送通知
    const isFirstUnlock = !existingBadge; // 首次点亮
    const isLevelUp = existingBadge && newLevel > levelBefore; // 等级提升

    if (isFirstUnlock || isLevelUp) {
      console.log(isFirstUnlock ? '首次点亮徽章，发送通知' : '等级提升，发送通知');
      
      // 获取新等级的称号
      const levelConfig = levelConfigs.find(c => c.level === newLevel);
      let title = '';
      
      if (badgeTrack === 'professional') {
        if (zone_type === 'enterprise') title = levelConfig?.title_enterprise;
        else if (zone_type === 'ecommerce') title = levelConfig?.title_ecommerce;
        else if (zone_type === 'short_video') title = levelConfig?.title_short_video;
      } else {
        if (zone_type === 'budget') title = levelConfig?.title_budget;
        else if (zone_type === 'free') title = levelConfig?.title_free;
      }

      // 专区名称映射
      const zoneNames: Record<string, string> = {
        enterprise: '企业专区',
        ecommerce: '电商专区',
        short_video: '短视频专区',
        budget: '百元专区',
        free: '免费专区',
      };

      const zoneName = zoneNames[zone_type] || zone_type;

      try {
        // 发送通知
        const notificationTitle = isFirstUnlock ? '🎉 徽章点亮' : '🎉 徽章升级';
        const notificationContent = isFirstUnlock 
          ? `恭喜您点亮「${zoneName}」徽章，获得「${title}」称号！`
          : `恭喜您在「${zoneName}」晋升为「${title}」！`;

        const { error: notifyError } = await supabase.from('notifications').insert({
          user_id,
          type: 'badge_upgrade',
          title: notificationTitle,
          content: notificationContent,
          related_type: 'system',
          metadata: {
            badge_track: badgeTrack,
            zone_type,
            level_before: levelBefore,
            level_after: newLevel,
            title,
            is_first_unlock: isFirstUnlock,
            action_url: '/profile',
          },
        });

        if (notifyError) {
          console.error('发送徽章通知失败:', notifyError);
        } else {
          console.log('徽章通知发送成功');
        }
      } catch (notifyError) {
        console.error('发送徽章通知异常:', notifyError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        badge_update: {
          badge_track: badgeTrack,
          zone_type,
          exp_gained: expGained,
          total_exp: newTotalExp,
          level_before: levelBefore,
          level_after: newLevel,
          upgraded: newLevel > levelBefore,
        },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('更新徽章经验值失败:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
