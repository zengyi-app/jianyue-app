-- 通知系统验证 SQL 脚本
-- 用于测试后验证通知是否正确创建

-- 1. 查看所有通知（按时间倒序）
SELECT 
  n.id,
  n.type as 通知类型,
  n.title as 标题,
  n.content as 内容,
  p.phone as 接收者,
  p.nickname as 接收者昵称,
  n.is_read as 已读,
  n.created_at as 创建时间
FROM notifications n
LEFT JOIN profiles p ON n.user_id = p.id
ORDER BY n.created_at DESC;

-- 2. 统计每个用户的通知数量
SELECT 
  p.phone as 用户,
  p.nickname as 昵称,
  COUNT(*) as 通知总数,
  COUNT(CASE WHEN n.is_read = false THEN 1 END) as 未读数量,
  COUNT(CASE WHEN n.type = 'task_apply' THEN 1 END) as 任务申请,
  COUNT(CASE WHEN n.type = 'match_success' THEN 1 END) as 匹配成功,
  COUNT(CASE WHEN n.type = 'selected' THEN 1 END) as 被选中,
  COUNT(CASE WHEN n.type = 'application_rejected' THEN 1 END) as 申请被拒,
  COUNT(CASE WHEN n.type = 'work_submitted' THEN 1 END) as 作品提交,
  COUNT(CASE WHEN n.type = 'review_passed' THEN 1 END) as 验收通过,
  COUNT(CASE WHEN n.type = 'task_confirmed' THEN 1 END) as 任务确认,
  COUNT(CASE WHEN n.type = 'review_received' THEN 1 END) as 收到评价
FROM notifications n
LEFT JOIN profiles p ON n.user_id = p.id
GROUP BY p.phone, p.nickname
ORDER BY p.phone;

-- 3. 按通知类型统计
SELECT 
  n.type as 通知类型,
  COUNT(*) as 数量,
  COUNT(CASE WHEN n.is_read = false THEN 1 END) as 未读数量
FROM notifications n
GROUP BY n.type
ORDER BY COUNT(*) DESC;

-- 4. 检查是否有通知创建失败（通过时间间隔判断）
SELECT 
  n1.type as 通知类型1,
  n2.type as 通知类型2,
  EXTRACT(EPOCH FROM (n2.created_at - n1.created_at)) as 时间间隔秒,
  CASE 
    WHEN EXTRACT(EPOCH FROM (n2.created_at - n1.created_at)) > 60 THEN '⚠️ 可能有问题'
    ELSE '✅ 正常'
  END as 状态
FROM notifications n1
JOIN notifications n2 ON n2.id > n1.id
ORDER BY n1.created_at;

-- 5. 验证预期的通知数量
-- 账号A（13800138001）应该有 6 条通知
-- 账号B（13881862640）应该有 4 条通知
-- 账号C（13678150595）应该有 1 条通知
SELECT 
  CASE 
    WHEN p.phone = '13800138001' THEN '账号A（发布者）'
    WHEN p.phone = '13881862640' THEN '账号B（创作者1）'
    WHEN p.phone = '13678150595' THEN '账号C（创作者2）'
    ELSE p.phone
  END as 账号,
  COUNT(*) as 实际通知数,
  CASE 
    WHEN p.phone = '13800138001' AND COUNT(*) = 6 THEN '✅ 正确'
    WHEN p.phone = '13881862640' AND COUNT(*) = 4 THEN '✅ 正确'
    WHEN p.phone = '13678150595' AND COUNT(*) = 1 THEN '✅ 正确'
    WHEN p.phone = '13800138001' THEN '❌ 应该是 6 条'
    WHEN p.phone = '13881862640' THEN '❌ 应该是 4 条'
    WHEN p.phone = '13678150595' THEN '❌ 应该是 1 条'
    ELSE '❓ 未知账号'
  END as 验证结果
FROM notifications n
LEFT JOIN profiles p ON n.user_id = p.id
WHERE p.phone IN ('13800138001', '13881862640', '13678150595')
GROUP BY p.phone
ORDER BY p.phone;

-- 6. 检查关键通知是否存在
SELECT 
  '任务申请通知' as 检查项,
  COUNT(*) as 数量,
  CASE WHEN COUNT(*) >= 2 THEN '✅ 正确' ELSE '❌ 应该至少有 2 条' END as 结果
FROM notifications WHERE type = 'task_apply'
UNION ALL
SELECT 
  '匹配成功通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 1 THEN '✅ 正确' ELSE '❌ 应该有 1 条' END
FROM notifications WHERE type = 'match_success'
UNION ALL
SELECT 
  '被选中通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 1 THEN '✅ 正确' ELSE '❌ 应该有 1 条' END
FROM notifications WHERE type = 'selected'
UNION ALL
SELECT 
  '申请被拒通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 1 THEN '✅ 正确' ELSE '❌ 应该有 1 条' END
FROM notifications WHERE type = 'application_rejected'
UNION ALL
SELECT 
  '作品提交通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 1 THEN '✅ 正确' ELSE '❌ 应该有 1 条' END
FROM notifications WHERE type = 'work_submitted'
UNION ALL
SELECT 
  '验收通过通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 1 THEN '✅ 正确' ELSE '❌ 应该有 1 条' END
FROM notifications WHERE type = 'review_passed'
UNION ALL
SELECT 
  '任务确认通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 2 THEN '✅ 正确' ELSE '❌ 应该有 2 条' END
FROM notifications WHERE type = 'task_confirmed'
UNION ALL
SELECT 
  '收到评价通知',
  COUNT(*),
  CASE WHEN COUNT(*) = 2 THEN '✅ 正确' ELSE '❌ 应该有 2 条' END
FROM notifications WHERE type = 'review_received';

-- 7. 查看最近创建的通知（最近 10 条）
SELECT 
  n.created_at as 创建时间,
  n.type as 类型,
  n.title as 标题,
  p.phone as 接收者,
  EXTRACT(EPOCH FROM (NOW() - n.created_at)) as 距现在秒数
FROM notifications n
LEFT JOIN profiles p ON n.user_id = p.id
ORDER BY n.created_at DESC
LIMIT 10;

-- 8. 总体验证
SELECT 
  COUNT(*) as 通知总数,
  CASE 
    WHEN COUNT(*) = 11 THEN '✅ 完美！所有通知都已创建'
    WHEN COUNT(*) > 11 THEN '⚠️ 通知数量超过预期'
    ELSE '❌ 通知数量不足，应该有 11 条'
  END as 验证结果
FROM notifications;
