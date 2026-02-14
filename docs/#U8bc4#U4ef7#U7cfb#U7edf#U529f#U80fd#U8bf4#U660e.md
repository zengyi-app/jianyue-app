# 评价系统功能说明

## 功能概述
剪约平台的评价系统在任务完成确认流程的最后环节自动触发，允许发布者和创作者相互评价，建立信用体系，提升平台服务质量。

## 触发机制

### 评价触发时机
评价系统在任务流程的最后阶段触发：

```
任务流程：
创作者提交作品 
  ↓
发布者确认收到作品
  ↓
发布者确认任务完成
  ↓
创作者确认任务完成
  ↓
任务状态变为"已完成"
  ↓
【自动弹出评价对话框】← 评价触发点
```

### 触发规则
1. **双方确认后触发**：只有当发布者和创作者都确认任务完成后，任务状态才会变为"completed"
2. **自动弹出对话框**：任务完成的瞬间，确认操作的用户会立即看到评价对话框
3. **一次性评价**：每个用户对每个任务只能评价一次
4. **可延后评价**：用户可以关闭对话框，稍后在任务详情页点击"去评价"按钮

## 评价内容

### 1. 星级评分（必填）
- **评分范围**：1-5星
- **默认值**：5星
- **交互方式**：点击星星图标选择评分
- **视觉反馈**：鼠标悬停时显示预览效果

### 2. 评价内容（可选）
- **字数限制**：最多500字
- **输入方式**：多行文本框
- **提示文本**：
  - 发布者评价创作者："分享您对创作者的评价，如作品质量、沟通效率等..."
  - 创作者评价发布者："分享您对发布者的评价，如需求明确度、沟通态度等..."

### 3. 按时完成标记（仅发布者评价创作者）
- **选项**：按时完成 / 未按时完成
- **默认值**：按时完成
- **用途**：影响创作者的"按时率"信用指标

## 评价流程

### 发布者评价创作者

1. **确认任务完成**
   - 发布者在任务详情页或聊天页点击"确认完成"
   - 创作者也确认完成
   - 任务状态变为"已完成"

2. **评价对话框弹出**
   - 标题："评价创作者"
   - 描述："请对 [创作者昵称] 的工作表现进行评价"

3. **填写评价内容**
   - 选择星级评分（1-5星）
   - 选择是否按时完成
   - 填写评价文字（可选）

4. **提交评价**
   - 点击"提交评价"按钮
   - 系统保存评价数据
   - 发送通知给创作者："您在任务「任务标题」中收到了X星评价"

5. **评价完成**
   - 显示"评价提交成功"提示
   - 对话框关闭
   - 任务详情页显示"您已完成评价"

### 创作者评价发布者

1. **确认任务完成**
   - 创作者在任务详情页或聊天页点击"确认完成"
   - 发布者也确认完成
   - 任务状态变为"已完成"

2. **评价对话框弹出**
   - 标题："评价发布者"
   - 描述："请对 [发布者昵称] 的合作体验进行评价"

3. **填写评价内容**
   - 选择星级评分（1-5星）
   - 填写评价文字（可选）
   - 注意：创作者评价不包含"按时完成"选项

4. **提交评价**
   - 点击"提交评价"按钮
   - 系统保存评价数据
   - 发送通知给发布者："您在任务「任务标题」中收到了X星评价"

5. **评价完成**
   - 显示"评价提交成功"提示
   - 对话框关闭
   - 任务详情页显示"您已完成评价"

## 界面设计

### 评价对话框
```
┌─────────────────────────────────────┐
│ 评价创作者                      [X]  │
│ 请对 张三 的工作表现进行评价        │
├─────────────────────────────────────┤
│ 评分                                 │
│ ★ ★ ★ ★ ★  5 星                    │
│                                      │
│ 是否按时完成                         │
│ [按时完成] [未按时完成]              │
│                                      │
│ 评价内容（可选）                     │
│ ┌─────────────────────────────────┐ │
│ │ 分享您对创作者的评价...          │ │
│ │                                  │ │
│ │                                  │ │
│ └─────────────────────────────────┘ │
│                            0/500     │
│                                      │
│              [取消]  [提交评价]      │
└─────────────────────────────────────┘
```

### 任务详情页 - 已完成未评价
```
任务状态：已完成

┌─────────────────────────────────────┐
│         [去评价]                     │
└─────────────────────────────────────┘
```

### 任务详情页 - 已评价
```
任务状态：已完成

┌─────────────────────────────────────┐
│      您已完成评价                    │
└─────────────────────────────────────┘
```

## 技术实现

### 数据库表结构
```sql
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id),
  reviewer_id UUID NOT NULL REFERENCES profiles(id),
  reviewee_id UUID NOT NULL REFERENCES profiles(id),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  is_ontime BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### API 函数

#### 创建评价
```typescript
export const createReview = async (review: Omit<Review, 'id' | 'created_at'>) => {
  const { data, error } = await supabase
    .from('reviews')
    .insert(review)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Review;
};
```

#### 检查是否已评价
```typescript
export const hasUserReviewedTask = async (taskId: string, reviewerId: string) => {
  const { data, error } = await supabase
    .from('reviews')
    .select('id')
    .eq('task_id', taskId)
    .eq('reviewer_id', reviewerId)
    .maybeSingle();
  
  if (error) throw error;
  return !!data;
};
```

#### 获取任务评价
```typescript
export const getTaskReviews = async (taskId: string) => {
  const { data, error } = await supabase
    .from('reviews')
    .select(`
      *,
      reviewer:profiles!reviews_reviewer_id_fkey(*),
      reviewee:profiles!reviews_reviewee_id_fkey(*)
    `)
    .eq('task_id', taskId);
  
  if (error) throw error;
  return Array.isArray(data) ? data as Review[] : [];
};
```

### 前端实现

#### 评价对话框组件
```typescript
<ReviewDialog
  open={reviewDialogOpen}
  onOpenChange={setReviewDialogOpen}
  onSubmit={handleSubmitReview}
  revieweeName={
    task.publisher_id === user.id
      ? task.selected_creator?.nickname || '创作者'
      : task.publisher?.nickname || '发布者'
  }
  isPublisher={task.publisher_id === user.id}
/>
```

#### 确认任务完成时触发评价
```typescript
const handleConfirmTask = async () => {
  // ... 确认任务逻辑
  
  // 检查是否双方都确认了
  if (updatedTask && updatedTask.status === 'completed') {
    toast.success('任务已完成！');
    // 任务完成后，显示评价对话框
    setReviewDialogOpen(true);
  }
  
  // ...
};
```

#### 提交评价
```typescript
const handleSubmitReview = async (rating: number, comment: string, isOntime: boolean) => {
  const isPublisher = task.publisher_id === user.id;
  const revieweeId = isPublisher ? task.selected_creator_id : task.publisher_id;

  await createReview({
    task_id: id,
    reviewer_id: user.id,
    reviewee_id: revieweeId,
    rating,
    comment: comment || undefined,
    is_ontime: isOntime,
  });

  toast.success('评价提交成功');
  setHasReviewed(true);

  // 发送通知给被评价者
  await createNotification({
    user_id: revieweeId,
    type: 'review_received',
    title: '收到新评价',
    content: `您在任务「${task.title}」中收到了${rating}星评价`,
    related_id: id,
  });
};
```

## 信用体系关联

### 创作者信用指标
评价数据影响创作者的以下信用指标：

1. **好评率**
   - 计算方式：4星及以上评价数 / 总评价数
   - 显示位置：个人中心、任务申请页

2. **按时率**
   - 计算方式：按时完成任务数 / 总完成任务数
   - 数据来源：发布者评价中的"是否按时完成"标记

3. **平均评分**
   - 计算方式：所有评价的平均分
   - 显示位置：个人主页、申请者列表

### 发布者信用指标
评价数据影响发布者的以下信用指标：

1. **创作者好评率**
   - 计算方式：4星及以上评价数 / 总评价数
   - 显示位置：个人中心、任务详情页

2. **平均评分**
   - 计算方式：所有评价的平均分
   - 显示位置：个人主页

## 通知机制

### 收到评价通知
- **触发时机**：对方提交评价后
- **通知类型**：review_received
- **通知标题**："收到新评价"
- **通知内容**："您在任务「任务标题」中收到了X星评价"
- **跳转链接**：点击通知跳转到任务详情页

## 用户体验优化

### 1. 自动触发
- 任务完成后立即弹出评价对话框
- 无需用户主动寻找评价入口
- 提高评价完成率

### 2. 可延后评价
- 用户可以关闭对话框，稍后再评价
- 任务详情页显示"去评价"按钮
- 灵活满足不同用户需求

### 3. 防重复评价
- 系统检查用户是否已评价
- 已评价的任务显示"您已完成评价"
- 避免重复评价和数据混乱

### 4. 即时反馈
- 提交评价后立即显示成功提示
- 对话框自动关闭
- 页面状态实时更新

### 5. 友好提示
- 清晰的评价指引
- 字数限制实时显示
- 星级评分视觉反馈

## 特殊情况处理

### 1. 未评价提醒
- 任务完成后，未评价的用户在任务详情页看到"去评价"按钮
- 可考虑在一定时间后发送提醒通知

### 2. 恶意评价处理
- 可考虑添加评价申诉机制
- 平台管理员可审核和处理争议评价

### 3. 评价修改
- 当前版本不支持评价修改
- 未来可考虑添加限时修改功能

### 4. 匿名评价
- 当前版本评价不匿名
- 评价者和被评价者信息都可见

## 数据统计

### 评价数据用途
1. **个人信用评分**：计算用户的信用指标
2. **任务匹配优化**：优先推荐高信用用户
3. **平台数据分析**：了解服务质量和用户满意度
4. **争议处理依据**：作为纠纷处理的参考

### 统计指标
- 总评价数
- 平均评分
- 好评率（4星及以上）
- 按时完成率（创作者）
- 评价完成率（已完成任务中有评价的比例）

## 未来扩展

可能的功能扩展方向：
- 评价标签（如"沟通顺畅"、"作品优质"、"响应及时"等）
- 评价回复功能
- 评价申诉机制
- 评价修改功能（限时）
- 评价展示页面（个人主页显示收到的评价）
- 评价筛选和排序
- 评价数据可视化
- 匿名评价选项
