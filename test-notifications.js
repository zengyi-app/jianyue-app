/**
 * 通知系统测试脚本
 * 
 * 使用方法：
 * 1. 在浏览器 Console 中运行此脚本
 * 2. 查看输出日志
 * 3. 检查通知是否创建成功
 */

// 测试通知创建
async function testNotificationSystem() {
  console.log('=== 开始测试通知系统 ===');
  
  try {
    // 获取当前用户
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
      console.error('❌ 用户未登录');
      return;
    }
    console.log('✅ 当前用户:', user.id);
    
    // 测试1: 创建单个通知
    console.log('\n--- 测试1: 创建单个通知 ---');
    const notification1 = {
      user_id: user.id,
      type: 'test',
      title: '测试通知1',
      content: '这是一条测试通知',
      related_type: 'system',
      related_id: null,
      metadata: {
        test: true,
        timestamp: new Date().toISOString(),
      },
    };
    
    console.log('准备创建通知:', notification1);
    const { data: created1, error: error1 } = await window.supabase
      .from('notifications')
      .insert(notification1)
      .select();
    
    if (error1) {
      console.error('❌ 创建通知失败:', error1);
    } else {
      console.log('✅ 通知创建成功:', created1);
    }
    
    // 测试2: 批量创建通知
    console.log('\n--- 测试2: 批量创建通知 ---');
    const notifications = [
      {
        user_id: user.id,
        type: 'test',
        title: '批量测试通知1',
        content: '这是批量测试通知1',
        related_type: 'system',
        related_id: null,
        metadata: {},
      },
      {
        user_id: user.id,
        type: 'test',
        title: '批量测试通知2',
        content: '这是批量测试通知2',
        related_type: 'system',
        related_id: null,
        metadata: {},
      },
    ];
    
    console.log('准备批量创建通知:', notifications);
    const { data: created2, error: error2 } = await window.supabase
      .from('notifications')
      .insert(notifications)
      .select();
    
    if (error2) {
      console.error('❌ 批量创建通知失败:', error2);
    } else {
      console.log('✅ 批量通知创建成功:', created2);
    }
    
    // 测试3: 查询通知
    console.log('\n--- 测试3: 查询通知 ---');
    const { data: allNotifications, error: error3 } = await window.supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    
    if (error3) {
      console.error('❌ 查询通知失败:', error3);
    } else {
      console.log('✅ 查询成功，共', allNotifications.length, '条通知');
      console.log('通知列表:', allNotifications);
    }
    
    // 测试4: 测试 RLS 策略 - 尝试为其他用户创建通知
    console.log('\n--- 测试4: 测试 RLS 策略 ---');
    const otherUserId = '00000000-0000-0000-0000-000000000000'; // 假的用户ID
    const notification4 = {
      user_id: otherUserId,
      type: 'test',
      title: '为其他用户创建的通知',
      content: '测试是否可以为其他用户创建通知',
      related_type: 'system',
      related_id: null,
      metadata: {},
    };
    
    console.log('尝试为其他用户创建通知:', notification4);
    const { data: created4, error: error4 } = await window.supabase
      .from('notifications')
      .insert(notification4)
      .select();
    
    if (error4) {
      console.error('❌ 为其他用户创建通知失败（这是预期的）:', error4);
    } else {
      console.log('✅ 为其他用户创建通知成功（RLS 策略允许）:', created4);
    }
    
    console.log('\n=== 测试完成 ===');
    
  } catch (error) {
    console.error('❌ 测试过程中发生错误:', error);
  }
}

// 清理测试通知
async function cleanupTestNotifications() {
  console.log('=== 清理测试通知 ===');
  
  try {
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
      console.error('❌ 用户未登录');
      return;
    }
    
    const { data, error } = await window.supabase
      .from('notifications')
      .delete()
      .eq('user_id', user.id)
      .eq('type', 'test')
      .select();
    
    if (error) {
      console.error('❌ 清理失败:', error);
    } else {
      console.log('✅ 已清理', data.length, '条测试通知');
    }
  } catch (error) {
    console.error('❌ 清理过程中发生错误:', error);
  }
}

// 导出函数到全局
window.testNotificationSystem = testNotificationSystem;
window.cleanupTestNotifications = cleanupTestNotifications;

console.log('通知系统测试脚本已加载');
console.log('运行 testNotificationSystem() 开始测试');
console.log('运行 cleanupTestNotifications() 清理测试通知');
