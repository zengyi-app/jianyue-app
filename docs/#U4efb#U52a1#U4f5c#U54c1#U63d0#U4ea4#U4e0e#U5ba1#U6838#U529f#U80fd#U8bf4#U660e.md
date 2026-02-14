# 任务作品提交与审核功能说明

## 功能概述
实现了任务作品提交和审核的完整流程，创作者可以提交作品，发布者可以查看、确认或退回作品。支持多次提交，创作者可以在发布者未操作时随时重新提交作品。

## 业务流程

### 原有流程
```
进行中 → 发布者确认收到 → 发布者确认完成 → 创作者确认完成 → 已完成
```

### 新流程
```
进行中 
  ↓
创作者提交作品（可多次提交）
  ↓
任务状态：submitted（已提交作品）
  ↓
发布者审核作品
  ├─ 确认作品 → 进入任务完成流程
  └─ 退回作品 → 任务状态回到 in_progress，创作者可重新提交
```

## 数据库设计

### 新增表：task_submissions

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | uuid | 主键 | PRIMARY KEY |
| task_id | uuid | 任务ID | NOT NULL, REFERENCES tasks(id) |
| creator_id | uuid | 创作者ID | NOT NULL, REFERENCES profiles(id) |
| submission_url | text | 作品链接 | NOT NULL |
| description | text | 作品说明 | 可选 |
| status | text | 提交状态 | CHECK (status IN ('pending', 'approved', 'rejected')) |
| feedback | text | 发布者反馈 | 可选 |
| version | integer | 提交版本号 | NOT NULL, DEFAULT 1 |
| created_at | timestamptz | 创建时间 | DEFAULT now() |
| reviewed_at | timestamptz | 审核时间 | 可选 |

#### 唯一约束
- `UNIQUE(task_id, version)` - 确保同一任务的版本号唯一

#### 索引
- `idx_task_submissions_task_id` - 按任务ID查询
- `idx_task_submissions_creator_id` - 按创作者ID查询
- `idx_task_submissions_status` - 按状态查询

### 任务状态扩展

在 `task_status` enum 中添加新状态：
- `submitted` - 已提交作品，等待发布者审核

完整状态列表：
- `published` - 已发布
- `in_progress` - 进行中
- `submitted` - 已提交作品
- `completed` - 已完成
- `cancelled` - 已取消

## 提交状态定义

| 状态值 | 显示文本 | 说明 |
|--------|---------|------|
| `pending` | 待审核 | 作品已提交，等待发布者审核 |
| `approved` | 已确认 | 发布者确认作品，可进入完成流程 |
| `rejected` | 已退回 | 发布者退回作品，需要修改 |

## 核心功能

### 1. 创作者提交作品

#### 功能描述
- 创作者在任务进行中时可以提交作品
- 支持提交作品链接（抖音、快手、百度网盘等）
- 可选填写作品说明
- 自动生成版本号（首次为1，后续递增）

#### 业务逻辑
```typescript
// 1. 获取当前任务的最大版本号
const maxVersion = await getMaxVersion(taskId);
const nextVersion = maxVersion + 1;

// 2. 创建提交记录
await createSubmission({
  task_id: taskId,
  creator_id: creatorId,
  submission_url: url,
  description: description,
  status: 'pending',
  version: nextVersion,
});

// 3. 更新任务状态
await updateTask(taskId, { status: 'submitted' });

// 4. 发送通知给发布者
await createNotification({
  user_id: publisherId,
  type: 'submission_created',
  title: '创作者提交了作品',
  content: `创作者提交了第${nextVersion}版作品，请查看审核`,
});
```

#### API 函数
```typescript
export const createSubmission = async (
  submission: Omit<TaskSubmission, 'id' | 'created_at' | 'reviewed_at'>
) => {
  // 自动计算版本号
  const nextVersion = await getNextVersion(submission.task_id);
  
  const { data, error } = await supabase
    .from('task_submissions')
    .insert({
      ...submission,
      version: nextVersion,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;
  return data as TaskSubmission;
};
```

### 2. 发布者审核作品

#### 功能描述
- 发布者可以查看创作者提交的作品
- 可以确认作品（进入完成流程）
- 可以退回作品（需填写反馈意见）
- 可以稍后处理（不做任何操作）

#### 确认作品流程
```typescript
// 1. 更新提交状态为 approved
await reviewSubmission(submissionId, 'approved', feedback);

// 2. 任务状态保持 submitted（或进入完成流程）
// 注：确认作品后，发布者可以点击"确认任务完成"

// 3. 发送通知给创作者
await createNotification({
  user_id: creatorId,
  type: 'submission_approved',
  title: '作品已确认',
  content: '发布者已确认您的作品，任务即将完成',
});
```

#### 退回作品流程
```typescript
// 1. 更新提交状态为 rejected
await reviewSubmission(submissionId, 'rejected', feedback);

// 2. 更新任务状态回到 in_progress
await updateTask(taskId, { status: 'in_progress' });

// 3. 发送通知给创作者（包含反馈意见）
await createNotification({
  user_id: creatorId,
  type: 'submission_rejected',
  title: '作品已退回',
  content: `发布者退回了您的作品，请根据反馈修改：${feedback}`,
});
```

#### API 函数
```typescript
export const reviewSubmission = async (
  submissionId: string,
  status: 'approved' | 'rejected',
  feedback?: string
) => {
  const { data, error } = await supabase
    .from('task_submissions')
    .update({
      status,
      feedback,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', submissionId)
    .select()
    .single();

  if (error) throw error;
  return data as TaskSubmission;
};
```

### 3. 创作者重新提交

#### 功能描述
- 创作者可以在以下情况重新提交作品：
  1. 作品被退回（status = 'rejected'）
  2. 发布者未操作（status = 'pending'）
- 每次提交都会创建新的版本记录
- 版本号自动递增

#### 业务逻辑
```typescript
// 1. 检查是否可以重新提交
const latestSubmission = await getLatestSubmission(taskId);
const canResubmit = !latestSubmission || 
                    latestSubmission.status === 'rejected' || 
                    latestSubmission.status === 'pending';

if (!canResubmit) {
  throw new Error('当前不能重新提交作品');
}

// 2. 创建新的提交记录（版本号+1）
await createSubmission({
  task_id: taskId,
  creator_id: creatorId,
  submission_url: newUrl,
  description: newDescription,
});

// 3. 更新任务状态为 submitted
await updateTask(taskId, { status: 'submitted' });

// 4. 发送通知给发布者
await createNotification({
  user_id: publisherId,
  type: 'submission_updated',
  title: '创作者重新提交了作品',
  content: `创作者提交了新版本作品，请查看审核`,
});
```

### 4. 查看提交历史

#### 功能描述
- 双方都可以查看所有提交记录
- 按版本号倒序排列（最新的在前）
- 显示每个版本的状态、反馈等信息

#### API 函数
```typescript
export const getTaskSubmissions = async (taskId: string) => {
  const { data, error } = await supabase
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)
    .order('version', { ascending: false });

  if (error) throw error;
  return (data || []) as TaskSubmission[];
};

export const getLatestSubmission = async (taskId: string) => {
  const { data, error } = await supabase
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as TaskSubmission | null;
};
```

## 组件设计

### 1. SubmissionDialog - 提交作品对话框

#### 功能
- 创作者提交作品的表单
- 输入作品链接（必填）
- 输入作品说明（选填）
- 显示版本号
- 提供使用提示

#### Props
```typescript
interface SubmissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (submissionUrl: string, description: string) => Promise<void>;
  version?: number;
}
```

#### 使用示例
```tsx
<SubmissionDialog
  open={submissionDialogOpen}
  onOpenChange={setSubmissionDialogOpen}
  onSubmit={handleSubmitWork}
  version={nextVersion}
/>
```

### 2. ReviewSubmissionDialog - 审核作品对话框

#### 功能
- 发布者审核作品的界面
- 显示作品链接（可点击打开）
- 显示作品说明
- 显示提交状态和版本号
- 输入反馈意见
- 确认或退回作品

#### Props
```typescript
interface ReviewSubmissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submission: TaskSubmission | null;
  onApprove: (feedback?: string) => Promise<void>;
  onReject: (feedback: string) => Promise<void>;
}
```

#### 使用示例
```tsx
<ReviewSubmissionDialog
  open={reviewSubmissionDialogOpen}
  onOpenChange={setReviewSubmissionDialogOpen}
  submission={currentSubmission}
  onApprove={handleApproveSubmission}
  onReject={handleRejectSubmission}
/>
```

## 权限控制（RLS 策略）

### 查看权限
```sql
-- 创作者可以查看自己的提交
CREATE POLICY "创作者可以查看自己的提交"
  ON task_submissions FOR SELECT
  USING (auth.uid() = creator_id);

-- 发布者可以查看任务的所有提交
CREATE POLICY "发布者可以查看任务的所有提交"
  ON task_submissions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_submissions.task_id
        AND tasks.publisher_id = auth.uid()
    )
  );
```

### 创建权限
```sql
-- 创作者可以创建提交
CREATE POLICY "创作者可以创建提交"
  ON task_submissions FOR INSERT
  WITH CHECK (auth.uid() = creator_id);
```

### 更新权限
```sql
-- 发布者可以更新提交状态（审核）
CREATE POLICY "发布者可以更新提交状态"
  ON task_submissions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM tasks
      WHERE tasks.id = task_submissions.task_id
        AND tasks.publisher_id = auth.uid()
    )
  );
```

## 通知系统集成

### 通知类型

| 通知类型 | 标题 | 内容 | 接收者 |
|---------|------|------|--------|
| `submission_created` | 创作者提交了作品 | 创作者提交了第X版作品，请查看审核 | 发布者 |
| `submission_updated` | 创作者重新提交了作品 | 创作者提交了新版本作品，请查看审核 | 发布者 |
| `submission_approved` | 作品已确认 | 发布者已确认您的作品，任务即将完成 | 创作者 |
| `submission_rejected` | 作品已退回 | 发布者退回了您的作品，请根据反馈修改：{feedback} | 创作者 |

### 通知发送时机

1. **创作者首次提交作品**：发送 `submission_created` 通知给发布者
2. **创作者重新提交作品**：发送 `submission_updated` 通知给发布者
3. **发布者确认作品**：发送 `submission_approved` 通知给创作者
4. **发布者退回作品**：发送 `submission_rejected` 通知给创作者（包含反馈意见）

## 用户界面设计

### 创作者视角

#### 任务进行中（in_progress）
```
┌─────────────────────────────────┐
│ 任务聊天页面                      │
├─────────────────────────────────┤
│ [提交作品] 按钮                   │
│                                 │
│ 聊天记录...                      │
└─────────────────────────────────┘
```

#### 已提交作品（submitted）
```
┌─────────────────────────────────┐
│ 作品提交状态                      │
├─────────────────────────────────┤
│ ✓ 已提交第1版作品                │
│ 状态：待审核                      │
│ [查看详情] [重新提交]             │
│                                 │
│ 聊天记录...                      │
└─────────────────────────────────┘
```

#### 作品被退回
```
┌─────────────────────────────────┐
│ 作品提交状态                      │
├─────────────────────────────────┤
│ ✗ 第1版作品已退回                │
│ 反馈：请调整视频开头部分...       │
│ [重新提交作品]                    │
│                                 │
│ 聊天记录...                      │
└─────────────────────────────────┘
```

### 发布者视角

#### 收到作品提交
```
┌─────────────────────────────────┐
│ 作品审核                         │
├─────────────────────────────────┤
│ 创作者提交了第1版作品             │
│ [查看并审核]                      │
│                                 │
│ 聊天记录...                      │
└─────────────────────────────────┘
```

#### 审核作品对话框
```
┌─────────────────────────────────┐
│ 审核任务作品                      │
├─────────────────────────────────┤
│ 提交版本：第1版                   │
│ 提交状态：待审核                  │
│                                 │
│ 作品链接：https://...  [打开]    │
│ 作品说明：这是我的作品...         │
│                                 │
│ 反馈意见：                       │
│ [文本框]                         │
│                                 │
│ [稍后处理] [退回作品] [确认作品]  │
└─────────────────────────────────┘
```

## 完整流程示例

### 场景：创作者提交作品，发布者退回，创作者重新提交

#### 步骤 1：创作者首次提交
```
1. 创作者点击"提交作品"按钮
2. 填写作品链接和说明
3. 点击"提交作品"
4. 系统创建提交记录（version = 1, status = 'pending'）
5. 任务状态更新为 'submitted'
6. 发送通知给发布者："创作者提交了第1版作品，请查看审核"
```

#### 步骤 2：发布者退回作品
```
1. 发布者收到通知，点击查看
2. 打开审核对话框，查看作品
3. 填写反馈意见："请调整视频开头部分"
4. 点击"退回作品"
5. 系统更新提交状态为 'rejected'
6. 任务状态更新回 'in_progress'
7. 发送通知给创作者："作品已退回，请根据反馈修改"
```

#### 步骤 3：创作者重新提交
```
1. 创作者收到通知，查看反馈
2. 修改作品后，点击"重新提交作品"
3. 填写新的作品链接和说明
4. 点击"提交作品"
5. 系统创建新提交记录（version = 2, status = 'pending'）
6. 任务状态更新为 'submitted'
7. 发送通知给发布者："创作者重新提交了作品"
```

#### 步骤 4：发布者确认作品
```
1. 发布者收到通知，点击查看
2. 打开审核对话框，查看新版本作品
3. 可选填写反馈意见："很好，符合要求"
4. 点击"确认作品"
5. 系统更新提交状态为 'approved'
6. 发送通知给创作者："作品已确认，任务即将完成"
7. 发布者可以点击"确认任务完成"进入完成流程
```

## 智能特性

### 1. 自动版本管理
- 系统自动计算版本号
- 无需手动输入版本号
- 版本号从1开始递增

### 2. 灵活的重新提交
- 创作者可以在发布者未操作时重新提交
- 不需要等待发布者退回
- 每次提交都会创建新版本

### 3. 完整的提交历史
- 保留所有版本的提交记录
- 可以查看每个版本的状态和反馈
- 便于追溯和问题排查

### 4. 友好的反馈机制
- 退回作品时必须填写反馈意见
- 确认作品时可选填写反馈
- 反馈内容会通过通知发送给创作者

## 数据一致性保证

### 1. 唯一约束
```sql
UNIQUE(task_id, version)
```
确保同一任务的版本号唯一，防止版本冲突。

### 2. 外键约束
```sql
task_id REFERENCES tasks(id) ON DELETE CASCADE
creator_id REFERENCES profiles(id) ON DELETE CASCADE
```
确保数据关联正确，任务或用户删除时自动清理相关数据。

### 3. 状态约束
```sql
CHECK (status IN ('pending', 'approved', 'rejected'))
```
确保提交状态值有效。

### 4. 事务性操作
所有涉及多个表的操作都在事务中完成，确保数据一致性。

## 性能优化

### 1. 索引优化
```sql
CREATE INDEX idx_task_submissions_task_id ON task_submissions(task_id);
CREATE INDEX idx_task_submissions_creator_id ON task_submissions(creator_id);
CREATE INDEX idx_task_submissions_status ON task_submissions(status);
```

### 2. 查询优化
- 使用 `maybeSingle()` 代替 `single()` 避免错误
- 使用 `order()` 和 `limit()` 获取最新记录
- 避免全表扫描

### 3. 数据加载
- 只加载必要的字段
- 使用分页加载历史记录
- 缓存最新提交记录

## 错误处理

### 1. 提交失败
```typescript
try {
  await createSubmission(...);
  toast.success('作品提交成功');
} catch (error) {
  console.error('提交作品失败:', error);
  toast.error('提交作品失败，请重试');
}
```

### 2. 审核失败
```typescript
try {
  await reviewSubmission(...);
  toast.success('审核完成');
} catch (error) {
  console.error('审核失败:', error);
  toast.error('审核失败，请重试');
}
```

### 3. 权限错误
- RLS 策略自动拒绝无权限操作
- 前端显示友好的错误提示
- 记录错误日志便于排查

## 测试场景

### 场景 1：首次提交作品
1. 创作者在任务进行中提交作品
2. 验证：提交记录创建成功，version = 1
3. 验证：任务状态更新为 'submitted'
4. 验证：发布者收到通知

### 场景 2：发布者确认作品
1. 发布者查看作品
2. 发布者确认作品
3. 验证：提交状态更新为 'approved'
4. 验证：创作者收到通知
5. 验证：可以进入任务完成流程

### 场景 3：发布者退回作品
1. 发布者查看作品
2. 发布者填写反馈并退回
3. 验证：提交状态更新为 'rejected'
4. 验证：任务状态回到 'in_progress'
5. 验证：创作者收到通知（包含反馈）

### 场景 4：创作者重新提交
1. 创作者查看反馈
2. 创作者重新提交作品
3. 验证：新提交记录创建成功，version = 2
4. 验证：任务状态更新为 'submitted'
5. 验证：发布者收到通知

### 场景 5：发布者未操作时重新提交
1. 创作者提交作品（version = 1）
2. 发布者未操作
3. 创作者重新提交作品
4. 验证：新提交记录创建成功，version = 2
5. 验证：旧提交记录仍然存在
6. 验证：发布者收到新通知

### 场景 6：查看提交历史
1. 创作者或发布者查看提交历史
2. 验证：显示所有版本记录
3. 验证：按版本号倒序排列
4. 验证：显示每个版本的状态和反馈

## 未来优化方向

### 1. 文件上传支持
- 支持直接上传视频文件
- 自动压缩和转码
- 提供在线预览

### 2. 版本对比
- 对比不同版本的差异
- 高亮显示修改内容
- 便于发布者查看改进

### 3. 批注功能
- 发布者可以在作品上添加批注
- 标记需要修改的位置
- 更直观的反馈方式

### 4. 自动提醒
- 发布者长时间未审核时提醒
- 创作者作品被退回时提醒
- 提高响应速度

### 5. 统计分析
- 统计平均审核时间
- 统计作品通过率
- 统计修改次数
- 优化流程效率

## 相关文件

- `supabase/migrations/*_create_task_submissions_table.sql` - 数据库表定义
- `supabase/migrations/*_add_submitted_status_to_enum.sql` - 任务状态扩展
- `src/types/types.ts` - 类型定义（TaskSubmission, SubmissionStatus）
- `src/db/api.ts` - API 函数（getTaskSubmissions, createSubmission, reviewSubmission）
- `src/components/SubmissionDialog.tsx` - 提交作品对话框组件
- `src/components/ReviewSubmissionDialog.tsx` - 审核作品对话框组件

## 注意事项

### 1. 版本号管理
- 版本号由系统自动生成
- 不要手动修改版本号
- 确保版本号的唯一性

### 2. 状态同步
- 提交作品后更新任务状态
- 退回作品后恢复任务状态
- 确保状态一致性

### 3. 通知及时性
- 所有关键操作都要发送通知
- 通知内容要清晰明确
- 包含必要的上下文信息

### 4. 权限控制
- 严格的 RLS 策略
- 创作者只能提交自己的作品
- 发布者只能审核自己的任务

### 5. 用户体验
- 友好的错误提示
- 清晰的操作指引
- 及时的状态反馈
