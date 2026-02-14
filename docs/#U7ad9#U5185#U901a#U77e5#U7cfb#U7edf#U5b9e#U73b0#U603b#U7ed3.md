# 剪约平台站内通知系统实现总结

## 系统概述

站内通知系统是任务状态变更的实时反馈机制，确保用户在关键节点及时获知任务进展。系统采用轮询方案（30秒）实现实时更新，简单可靠。

## 核心功能

### 1. 数据库设计

#### notifications 表结构
```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  related_type VARCHAR(50) NOT NULL,
  related_id UUID,
  metadata JSONB DEFAULT '{}'::jsonb,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### 索引优化
- `idx_notifications_user_read`: 优化未读通知查询
- `idx_notifications_created`: 优化时间排序
- `idx_notifications_user_created`: 优化用户通知列表查询

#### RLS 策略
- 用户只能查看自己的通知
- 系统可以创建通知（通过 service_role）
- 用户可以更新自己的通知（标记已读）

### 2. 通知类型

| 类型 | 说明 | 接收方 | 触发时机 |
|------|------|--------|----------|
| task_apply | 任务申请 | 发布者 | 创作者申请任务 |
| apply_full | 申请满额 | 发布者 | 申请人数达到上限 |
| match_success | 匹配成功 | 发布者 | 选择创作者后 |
| selected | 被选中 | 创作者 | 被发布者选中 |
| application_rejected | 申请被拒 | 创作者 | 未被选中（批量） |
| work_submitted | 作品提交 | 发布者 | 创作者提交作品 |
| review_passed | 验收通过 | 创作者 | 发布者验收通过 |
| need_revision | 需修改 | 创作者 | 发布者要求修改 |
| task_completed | 任务完成 | 双方 | 任务完成 |
| task_confirmed | 任务确认 | 对方 | 一方确认任务 |
| task_cancelled | 任务取消 | 相关方 | 任务被取消 |
| review_received | 收到评价 | 被评价者 | 收到评价 |

### 3. API 实现

#### 核心 API 函数

```typescript
// 获取通知列表
getNotifications(userId: string, limit = 50): Promise<Notification[]>

// 获取未读计数
getUnreadNotificationsCount(userId: string): Promise<number>

// 标记单个通知为已读
markNotificationAsRead(notificationId: string): Promise<void>

// 批量标记已读
markAllNotificationsAsRead(userId: string): Promise<void>

// 创建单个通知
createNotification(notification: Omit<Notification, 'id' | 'created_at' | 'is_read'>): Promise<Notification>

// 批量创建通知
createNotifications(notifications: Omit<Notification, 'id' | 'created_at' | 'is_read'>[]): Promise<Notification[]>
```

#### 通知辅助函数

封装在 `src/utils/notifications.ts` 中，提供便捷的通知创建方法：

```typescript
// 任务申请通知
notifyTaskApply(publisherId, taskId, taskTitle, applicantCount)

// 申请满额通知
notifyApplyFull(publisherId, taskId, taskTitle, maxApplications)

// 匹配成功通知
notifyMatchSuccess(publisherId, taskId, taskTitle, creatorName)

// 被选中通知
notifySelected(creatorId, taskId, taskTitle, publisherName)

// 批量申请被拒通知
notifyApplicationsRejected(creatorIds, taskId, taskTitle)

// 作品提交通知
notifyWorkSubmitted(publisherId, taskId, taskTitle, creatorName)

// 验收通过通知
notifyReviewPassed(creatorId, taskId, taskTitle)

// 需修改通知
notifyNeedRevision(creatorId, taskId, taskTitle, feedback)

// 任务完成通知
notifyTaskCompleted(userIds, taskId, taskTitle)

// 任务取消通知
notifyTaskCancelled(userIds, taskId, taskTitle, reason)
```

### 4. 通知触发集成

#### 任务申请（TaskApplyPage.tsx）
```typescript
// 创建申请后
await createApplication({ ... });

// 发送通知
await notifyTaskApply(publisherId, taskId, taskTitle, newApplicationsCount);

// 如果申请满额
if (newApplicationsCount >= maxApplications) {
  await notifyApplyFull(publisherId, taskId, taskTitle, maxApplications);
}
```

#### 选择创作者（TaskDetailPage.tsx）
```typescript
// 选择创作者
const result = await selectCreator(taskId, creatorId);

// 发送匹配成功通知给发布者
await notifyMatchSuccess(publisherId, taskId, taskTitle, creatorName);

// 发送被选中通知给创作者
await notifySelected(creatorId, taskId, taskTitle, publisherName);

// 批量发送申请被拒通知
await notifyApplicationsRejected(rejectedCreatorIds, taskId, taskTitle);
```

#### 作品提交（TaskChatPage.tsx）
```typescript
// 创建提交记录
await createSubmission({ ... });

// 发送通知给发布者
await notifyWorkSubmitted(publisherId, taskId, taskTitle, creatorName);
```

#### 审核作品（TaskChatPage.tsx）
```typescript
// 验收通过
await reviewSubmission(submissionId, 'approved', feedback);
await notifyReviewPassed(creatorId, taskId, taskTitle);

// 要求修改
await reviewSubmission(submissionId, 'rejected', feedback);
await notifyNeedRevision(creatorId, taskId, taskTitle, feedback);
```

### 5. 通知中心页面

#### 功能特性

1. **通知列表展示**
   - 按时间倒序排列
   - 分组显示：今日、昨日、更早
   - 未读通知高亮显示

2. **通知卡片**
   - 图标：根据通知类型显示对应 emoji
   - 标题：通知标题
   - 内容：通知详细内容
   - 时间：相对时间显示（刚刚、X分钟前、X小时前、X天前）
   - 未读标记：显示"新"徽章

3. **交互功能**
   - 点击通知：自动标记已读并跳转到相关页面
   - 一键已读：批量标记所有未读通知为已读
   - 未读计数：显示未读通知数量

4. **空状态**
   - 暂无通知时显示友好提示

#### 页面结构

```
通知中心
├── 头部
│   ├── 标题：通知中心
│   ├── 未读计数：X 条未读通知
│   └── 全部已读按钮
└── 通知列表
    ├── 今日
    │   └── 通知卡片...
    ├── 昨日
    │   └── 通知卡片...
    └── 更早
        └── 通知卡片...
```

### 6. 未读计数与红点提醒

#### 底部导航红点

在 `BottomNav.tsx` 中实现：

```typescript
// 加载未读计数
const [unreadCount, setUnreadCount] = useState(0);

useEffect(() => {
  if (user) {
    loadUnreadCount();
    // 每30秒轮询一次
    const interval = setInterval(loadUnreadCount, 30000);
    return () => clearInterval(interval);
  }
}, [user]);

// 显示红点
{showBadge && (
  <span className="absolute -top-1 -right-1 ...">
    {unreadCount > 99 ? '99+' : unreadCount}
  </span>
)}
```

#### 轮询更新机制

- 每30秒自动查询未读计数
- 用户登录后立即查询
- 进入通知中心页面时刷新
- 标记已读后立即更新计数

### 7. 通知元数据

通知支持扩展元数据，用于存储额外信息：

```typescript
interface NotificationMetadata {
  task_id?: string;           // 任务ID
  task_title?: string;        // 任务标题
  creator_name?: string;      // 创作者名称
  publisher_name?: string;    // 发布者名称
  applicant_count?: number;   // 申请人数
  action_url?: string;        // 跳转链接
  feedback?: string;          // 反馈内容
  hours_left?: number;        // 剩余小时数
  [key: string]: any;         // 其他扩展字段
}
```

## 技术实现细节

### 1. 错误处理

所有通知发送都采用 try-catch 包裹，失败不影响主流程：

```typescript
try {
  await notifyTaskApply(...);
} catch (notificationError) {
  console.error('发送通知失败:', notificationError);
  // 通知失败不影响申请成功，只记录错误
}
```

### 2. 批量通知优化

使用批量创建 API 减少数据库请求：

```typescript
// 批量发送申请被拒通知
const notifications = creatorIds.map(creatorId => ({
  userId: creatorId,
  type: 'application_rejected',
  title: '申请未通过',
  content: `很遗憾，您申请的任务《${taskTitle}》未被选中`,
  relatedType: 'task',
  relatedId: taskId,
  metadata: { ... }
}));

await sendBatchNotifications(notifications);
```

### 3. 性能优化

- 数据库索引优化查询性能
- 轮询间隔设置为30秒，平衡实时性和性能
- 通知列表限制50条，避免一次加载过多数据
- 使用 RLS 策略确保数据安全

### 4. 用户体验优化

- 相对时间显示更友好
- 未读通知高亮显示
- 点击通知自动跳转
- 一键已读快速清理
- 红点提醒及时提示

## 使用示例

### 发送任务申请通知

```typescript
import { notifyTaskApply } from '@/utils/notifications';

// 创作者申请任务后
await notifyTaskApply(
  task.publisher_id,      // 发布者ID
  taskId,                 // 任务ID
  task.title,             // 任务标题
  newApplicationsCount    // 新的申请人数
);
```

### 批量发送申请被拒通知

```typescript
import { notifyApplicationsRejected } from '@/utils/notifications';

// 选择创作者后，给其他申请者发送拒绝通知
await notifyApplicationsRejected(
  rejectedCreatorIds,     // 被拒绝的创作者ID数组
  taskId,                 // 任务ID
  task.title              // 任务标题
);
```

### 查询未读计数

```typescript
import { getUnreadNotificationsCount } from '@/db/api';

const count = await getUnreadNotificationsCount(userId);
console.log(`未读通知数量：${count}`);
```

### 标记所有通知为已读

```typescript
import { markAllNotificationsAsRead } from '@/db/api';

await markAllNotificationsAsRead(userId);
toast.success('已全部标记为已读');
```

## 测试要点

### 功能测试

1. **通知创建**
   - 任务申请后发布者收到通知
   - 选择创作者后双方收到通知
   - 作品提交后发布者收到通知
   - 审核通过/退回后创作者收到通知

2. **通知展示**
   - 通知列表正确显示
   - 未读通知高亮显示
   - 时间格式正确
   - 图标显示正确

3. **交互功能**
   - 点击通知标记已读
   - 点击通知跳转正确
   - 一键已读功能正常
   - 红点计数准确

4. **实时更新**
   - 30秒轮询正常工作
   - 未读计数实时更新
   - 进入页面自动刷新

### 性能测试

1. **批量通知**
   - 同时给15个申请者发拒绝通知
   - 验证批量创建性能

2. **查询性能**
   - 用户有100+通知时列表加载速度
   - 未读计数查询速度

3. **轮询影响**
   - 30秒轮询对性能的影响
   - 多用户同时轮询的负载

### 边界测试

1. **空状态**
   - 无通知时显示正确
   - 无未读通知时不显示红点

2. **大数据量**
   - 未读计数超过99显示"99+"
   - 通知列表分页加载

3. **错误处理**
   - 通知发送失败不影响主流程
   - 网络错误时的降级处理

## 后续优化建议

### 短期改进

1. **通知分类**
   - 添加通知分类筛选（任务相关、系统消息）
   - 支持按类型查看通知

2. **通知设置**
   - 允许用户设置通知偏好
   - 支持免打扰时段设置

3. **通知搜索**
   - 添加通知搜索功能
   - 支持按关键词筛选

### 长期优化

1. **WebSocket 推送**
   - 替换轮询为 WebSocket 实时推送
   - 提升实时性，减少服务器负载

2. **通知聚合**
   - 相同类型通知聚合显示
   - 减少通知骚扰

3. **通知历史**
   - 支持查看历史通知
   - 通知归档功能

4. **推送通知**
   - 集成浏览器推送通知
   - 支持移动端推送

## 总结

站内通知系统已完整实现，包括：

✅ **数据库层**：notifications 表、索引、RLS 策略
✅ **API 层**：通知创建、查询、标记已读、批量已读、未读计数
✅ **通知辅助函数**：封装各种业务场景的通知创建
✅ **通知触发**：任务申请、选择创作者、作品提交、审核、完成等
✅ **通知中心页面**：列表展示、分组、一键已读、点击跳转
✅ **红点提醒**：底部导航显示未读计数、30秒轮询更新
✅ **代码质量**：通过 lint 检查

系统采用轮询方案实现实时更新，简单可靠，满足业务需求。所有通知发送都采用错误隔离，确保通知失败不影响主流程。通知中心页面提供友好的用户体验，支持一键已读、点击跳转等功能。

---

**实现版本**：1.0
**实现日期**：2024-01-20
**状态**：已完成 ✅
