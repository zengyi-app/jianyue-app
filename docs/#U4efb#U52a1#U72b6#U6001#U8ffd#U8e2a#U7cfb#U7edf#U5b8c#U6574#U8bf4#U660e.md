# 任务状态追踪系统完整说明

## 系统概述
剪约平台的任务状态追踪系统实现了从任务发布到完成的全流程状态管理，确保任务状态实时更新，特别是在发布者选中一个申请者后，自动拒绝其他申请者并释放额度。

## 任务状态流程图

```
任务发布
   ↓
published（可申请）
   ↓
[创作者申请] → 申请数量 < 15
   ↓
[发布者选择创作者]
   ↓
in_progress（进行中）
   ├─ 被选中的申请者：accepted（已接受）
   └─ 其他申请者：rejected（申请失败）← 自动拒绝 + 释放额度 + 发送通知
   ↓
[创作者提交作品]
   ↓
[发布者确认收到] → publisher_confirmed = true
   ↓
[发布者确认完成] → publisher_confirmed = true
   ↓
[创作者确认完成] → creator_confirmed = true
   ↓
completed（已完成）→ 触发评价系统
```

## 任务状态定义

### Task 状态（tasks.status）

| 状态值 | 显示文本 | 说明 | 触发条件 |
|--------|---------|------|---------|
| `published` | 可申请 | 任务已发布，等待创作者申请 | 发布者创建任务 |
| `in_progress` | 进行中 | 任务已匹配创作者，正在进行 | 发布者选中一个申请者 |
| `completed` | 已完成 | 任务已完成，双方已确认 | 发布者和创作者都确认完成 |
| `cancelled` | 已取消 | 任务被取消 | 发布者或创作者取消任务 |

### TaskApplication 状态（task_applications.status）

| 状态值 | 显示文本 | 说明 | 触发条件 |
|--------|---------|------|---------|
| `pending` | 等待选择 | 申请已提交，等待发布者选择 | 创作者提交申请 |
| `accepted` | 已接受 | 申请被接受，任务进行中 | 发布者选中该申请者 |
| `rejected` | 申请失败 | 申请被拒绝（主动或自动） | 发布者主动拒绝 或 其他人被选中 |
| `cancelled` | 已取消 | 创作者主动取消申请 | 创作者取消申请 |

## 核心功能：自动拒绝其他申请者

### 功能描述
当发布者选中一个申请者后，系统自动执行以下操作：
1. 更新被选中的申请状态为 `accepted`
2. 更新任务状态为 `in_progress`
3. 设置任务的 `selected_creator_id`
4. **自动拒绝所有其他 `pending` 状态的申请**
5. **为每个被拒绝的申请者释放额度**
6. **发送通知给所有被拒绝的申请者**

### 数据库实现 - RPC 函数

```sql
CREATE OR REPLACE FUNCTION accept_application_and_reject_others(
  p_application_id uuid,
  p_task_id uuid,
  p_creator_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
```

#### 函数逻辑

1. **更新被接受的申请**
```sql
UPDATE task_applications
SET status = 'accepted', updated_at = now()
WHERE id = p_application_id;
```

2. **更新任务状态**
```sql
UPDATE tasks
SET 
  status = 'in_progress',
  selected_creator_id = p_creator_id,
  updated_at = now()
WHERE id = p_task_id;
```

3. **自动拒绝其他申请者**
```sql
FOR v_other_application IN
  SELECT id, creator_id
  FROM task_applications
  WHERE task_id = p_task_id
    AND id != p_application_id
    AND status = 'pending'
LOOP
  -- 更新申请状态为 rejected
  UPDATE task_applications
  SET status = 'rejected', updated_at = now()
  WHERE id = v_other_application.id;

  -- 释放该申请者的额度
  PERFORM decrement_applications_count(v_other_application.creator_id);

  -- 创建通知
  INSERT INTO notifications (user_id, type, title, content, related_id)
  VALUES (
    v_other_application.creator_id,
    'application_rejected',
    '申请未通过',
    '很遗憾，您的任务申请未被选中',
    p_task_id
  );

  v_rejected_count := v_rejected_count + 1;
END LOOP;
```

4. **返回结果**
```sql
RETURN json_build_object(
  'success', true,
  'rejected_count', v_rejected_count,
  'message', format('已接受申请，自动拒绝了 %s 个其他申请者', v_rejected_count)
);
```

### API 层实现

```typescript
// src/db/api.ts
export const acceptApplicationAndRejectOthers = async (
  applicationId: string,
  taskId: string,
  creatorId: string
) => {
  const { data, error } = await supabase.rpc('accept_application_and_reject_others', {
    p_application_id: applicationId,
    p_task_id: taskId,
    p_creator_id: creatorId,
  });

  if (error) throw error;
  return data as { success: boolean; rejected_count: number; message: string };
};
```

### 前端实现

```typescript
// src/pages/TaskDetailPage.tsx
const handleAcceptApplication = async (application: TaskApplication) => {
  if (!id || !task) return;

  try {
    // 调用 RPC 函数：接受申请并自动拒绝其他申请者
    const result = await acceptApplicationAndRejectOthers(
      application.id,
      id,
      application.creator_id
    );

    // 发送通知给被接受的创作者
    await createNotification({
      user_id: application.creator_id,
      type: 'accepted',
      title: '申请已通过',
      content: `您的任务申请「${task.title}」已被接受，可以开始工作了！`,
      related_id: id,
    });

    // 显示成功消息，包含自动拒绝的数量
    if (result.rejected_count > 0) {
      toast.success(`已接受申请，自动拒绝了 ${result.rejected_count} 个其他申请者`);
    } else {
      toast.success('已接受申请，任务开始进行');
    }

    loadTaskDetail(); // 重新加载数据
  } catch (error) {
    console.error('接受申请失败:', error);
    toast.error('接受申请失败');
  }
};
```

## 状态显示映射

### 任务状态显示

```typescript
const getStatusText = (status: string) => {
  const statusMap: Record<string, string> = {
    published: '可申请',
    in_progress: '进行中',
    completed: '已完成',
    cancelled: '已取消',
  };
  return statusMap[status] || status;
};
```

### 申请状态显示

```typescript
const getStatusText = (status: string) => {
  const statusMap: Record<string, string> = {
    pending: '等待选择',
    accepted: '已接受',
    rejected: '申请失败',  // ← 关键：显示为"申请失败"而非"已拒绝"
    cancelled: '已取消',
  };
  return statusMap[status] || status;
};
```

### 状态颜色映射

```typescript
const getStatusVariant = (status: string) => {
  if (status === 'published' || status === 'accepted') return 'default';      // 蓝色
  if (status === 'in_progress' || status === 'pending') return 'secondary';   // 灰色
  if (status === 'completed') return 'outline';                               // 边框
  return 'destructive';                                                       // 红色（rejected, cancelled）
};
```

## 通知系统集成

### 通知类型

| 通知类型 | 标题 | 内容 | 接收者 |
|---------|------|------|--------|
| `accepted` | 申请已通过 | 您的任务申请「任务标题」已被接受，可以开始工作了！ | 被选中的创作者 |
| `application_rejected` | 申请未通过 | 很遗憾，您的任务申请未被选中 | 未被选中的创作者 |
| `task_confirmed` | 发布者/创作者已确认任务 | 任务「任务标题」的发布者/创作者已确认收到作品/完成任务 | 对方 |
| `review_received` | 收到新评价 | 您在任务「任务标题」中收到了X星评价 | 被评价者 |

### 通知发送时机

1. **申请被接受**：发布者选中申请者时
2. **申请被拒绝**：
   - 发布者主动拒绝
   - 其他申请者被选中时自动拒绝
3. **任务确认**：发布者或创作者确认任务时
4. **收到评价**：对方提交评价后

## 额度管理集成

### 额度占用规则

- **申请时占用**：创作者提交申请后，`current_tasks_count` +1
- **被拒绝时释放**：申请被拒绝（主动或自动），`current_tasks_count` -1
- **取消时释放**：创作者主动取消申请，`current_tasks_count` -1
- **完成时释放**：任务完成后，`current_tasks_count` -1

### 额度释放函数

```sql
-- 减少创作者的当前任务数量
CREATE OR REPLACE FUNCTION decrement_applications_count(creator_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE profiles
  SET current_tasks_count = GREATEST(current_tasks_count - 1, 0)
  WHERE id = creator_id;
END;
$$;
```

### 自动释放时机

1. **发布者主动拒绝申请**：调用 `releaseApplicationQuota`
2. **其他申请者被选中**：RPC 函数自动调用 `decrement_applications_count`
3. **创作者主动取消申请**：调用 `cancelApplication`

## 完整任务流程示例

### 场景：一个任务有 3 个申请者

#### 初始状态
```
任务：published（可申请）
申请者A：pending（等待选择）- 额度 1/5
申请者B：pending（等待选择）- 额度 1/5
申请者C：pending（等待选择）- 额度 1/5
```

#### 发布者选中申请者A
```
触发：handleAcceptApplication(申请者A)
执行：acceptApplicationAndRejectOthers()

结果：
任务：in_progress（进行中）
申请者A：accepted（已接受）- 额度 1/5（保持不变）
申请者B：rejected（申请失败）- 额度 0/5（自动释放）
申请者C：rejected（申请失败）- 额度 0/5（自动释放）

通知：
- 申请者A 收到："申请已通过"
- 申请者B 收到："申请未通过"
- 申请者C 收到："申请未通过"

提示：
发布者看到："已接受申请，自动拒绝了 2 个其他申请者"
```

#### 申请者A 提交作品
```
任务：in_progress（进行中）
申请者A：accepted（已接受）
```

#### 发布者确认收到作品
```
任务：in_progress（进行中）
publisher_confirmed：true
```

#### 发布者确认任务完成
```
任务：in_progress（进行中）
publisher_confirmed：true
```

#### 创作者确认任务完成
```
任务：completed（已完成）
creator_confirmed：true
申请者A：额度 0/5（任务完成后释放）

触发：评价系统
```

## 状态一致性保证

### 1. 事务性
- 所有状态更新在单个数据库事务中完成
- 确保状态变更的原子性

### 2. 并发控制
- 使用数据库锁防止并发问题
- `SECURITY DEFINER` 确保权限正确

### 3. 数据完整性
- 外键约束确保关联数据一致
- CHECK 约束验证状态值有效性

### 4. 错误处理
- 数据库层面的错误回滚
- 前端层面的友好提示
- 日志记录便于调试

## 用户体验优化

### 1. 实时反馈
- 状态变更后立即显示
- Toast 提示操作结果
- 自动刷新页面数据

### 2. 清晰的状态文本
- 使用用户友好的文本
- "申请失败"而非"已拒绝"
- 颜色编码辅助识别

### 3. 通知及时性
- 状态变更后立即发送通知
- 通知内容清晰明确
- 可点击跳转到相关任务

### 4. 额度透明化
- 实时显示当前额度
- 额度变更立即反映
- 清晰的额度规则说明

## 测试场景

### 场景 1：单个申请者
1. 创作者A申请任务
2. 发布者接受申请者A
3. 验证：任务状态变为 in_progress
4. 验证：申请者A状态变为 accepted
5. 验证：申请者A收到通知
6. 验证：没有其他申请者被拒绝

### 场景 2：多个申请者
1. 创作者A、B、C申请任务
2. 发布者接受申请者B
3. 验证：任务状态变为 in_progress
4. 验证：申请者B状态变为 accepted
5. 验证：申请者A、C状态变为 rejected
6. 验证：申请者A、C的额度被释放
7. 验证：申请者A、C收到"申请未通过"通知
8. 验证：申请者B收到"申请已通过"通知
9. 验证：发布者看到"自动拒绝了 2 个其他申请者"提示

### 场景 3：申请后取消
1. 创作者A、B申请任务
2. 创作者A主动取消申请
3. 发布者接受申请者B
4. 验证：只有申请者B被接受
5. 验证：没有其他申请者被自动拒绝（因为A已取消）

### 场景 4：完整流程
1. 发布者发布任务
2. 多个创作者申请
3. 发布者选中一个创作者
4. 其他创作者自动被拒绝
5. 创作者提交作品
6. 发布者确认收到
7. 发布者确认完成
8. 创作者确认完成
9. 任务状态变为 completed
10. 触发评价系统
11. 双方提交评价
12. 统计数据更新

## 监控和日志

### 关键指标
- 任务状态分布
- 申请接受率
- 自动拒绝数量
- 额度释放成功率
- 通知发送成功率

### 日志记录
- 状态变更日志
- 额度变更日志
- 通知发送日志
- 错误日志

### 异常处理
- 状态不一致检测
- 额度异常检测
- 通知发送失败重试
- 数据修复机制

## 未来优化方向

### 1. 批量操作优化
- 批量拒绝申请
- 批量发送通知
- 减少数据库查询次数

### 2. 实时推送
- WebSocket 实时状态更新
- 实时通知推送
- 减少轮询请求

### 3. 状态历史记录
- 记录所有状态变更
- 提供状态变更历史查询
- 便于问题追溯

### 4. 智能推荐
- 根据历史数据推荐创作者
- 自动匹配合适的任务
- 提高匹配成功率

### 5. 数据分析
- 任务完成率分析
- 申请成功率分析
- 用户行为分析
- 平台运营优化

## 相关文件

- `supabase/migrations/*_add_accept_application_with_auto_reject.sql` - RPC 函数定义
- `src/db/api.ts` - API 接口定义
- `src/pages/TaskDetailPage.tsx` - 任务详情页（接受申请）
- `src/pages/MyTasksPage.tsx` - 我的任务页（状态显示）
- `src/types/types.ts` - 类型定义

## 注意事项

### 1. 性能考虑
- RPC 函数涉及多个表操作
- 大量申请者时可能影响性能
- 建议添加数据库索引

### 2. 并发安全
- 使用数据库事务保证一致性
- 避免重复接受申请
- 防止竞态条件

### 3. 错误恢复
- 通知发送失败不影响主流程
- 额度释放失败需要记录日志
- 提供手动修复机制

### 4. 用户体验
- 清晰的状态提示
- 及时的通知反馈
- 友好的错误信息
