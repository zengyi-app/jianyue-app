# 仲裁功能问题修复记录

## 问题1：字段名错误

### 错误现象
申请仲裁按钮显示为灰色，无法点击。

### 错误日志
```
record "v_task" has no field "creator_id"
```

### 问题原因
在 RPC 函数中错误地使用了 `creator_id` 字段，但 tasks 表中的实际字段名是 `selected_creator_id`。

### 修复方案
将所有 `creator_id` 替换为 `selected_creator_id`：
- `can_apply_dispute` 函数
- `create_task_dispute` 函数

### 修复提交
Commit: dc4c5a3 - 修复仲裁功能字段名错误导致按钮无法点击的问题

---

## 问题2：任务状态枚举值错误

### 错误现象
修复字段名后，申请仲裁按钮仍然是灰色的，无法点击。

### 错误日志
```
invalid input value for enum task_status: "pending_review"
```

### 问题原因
混淆了两个概念：
1. **任务状态（task_status）**：tasks 表中的实际状态字段，是数据库枚举类型
2. **争议阶段（dispute_stage）**：描述争议发生在哪个阶段的标签，是自定义字符串

在 RPC 函数中使用了不存在的任务状态枚举值：
- ❌ `pending_review`
- ❌ `pending_confirm_received`
- ❌ `pending_confirm_completed`

### 实际的任务状态枚举值
```sql
SELECT enumlabel FROM pg_enum 
WHERE enumtypid = 'task_status'::regtype 
ORDER BY enumsortorder;
```

结果：
- ✅ `published` - 已发布
- ✅ `in_progress` - 进行中
- ✅ `submitted` - 已提交作品
- ✅ `completed` - 已完成
- ✅ `cancelled` - 已取消

### 修复方案

#### 1. 数据库层（RPC函数）
将状态检查条件从：
```sql
IF v_task.status NOT IN ('in_progress', 'pending_review', 'pending_confirm_received', 'pending_confirm_completed') THEN
```

修改为：
```sql
IF v_task.status NOT IN ('in_progress', 'submitted') THEN
```

#### 2. 前端组件层
**DisputeButton.tsx**：
```typescript
// 修改前
const stageMap: Record<string, DisputeStage> = {
  'in_progress': 'in_progress',
  'pending_review': 'pending_review',
  'pending_confirm_received': 'pending_confirm_received',
  'pending_confirm_completed': 'pending_confirm_completed',
};

// 修改后
const stageMap: Record<string, DisputeStage> = {
  'in_progress': 'in_progress',      // 进行中
  'submitted': 'pending_review',     // 已提交作品，等待验收
};
```

**TaskDetailPage.tsx**：
```typescript
// 修改前
['in_progress', 'pending_review', 'pending_confirm_received', 'pending_confirm_completed'].includes(task.status)

// 修改后
['in_progress', 'submitted'].includes(task.status)
```

### 任务状态与争议阶段的映射关系

| 任务状态（task_status） | 争议阶段（dispute_stage） | 说明 |
|------------------------|-------------------------|------|
| `in_progress` | `in_progress` | 任务进行中，双方可能因制作问题、沟通问题等产生争议 |
| `submitted` | `pending_review` | 创作者已提交作品，等待发布者验收，可能因作品质量、需求不符等产生争议 |

**注意**：
- 任务状态（task_status）是数据库中的实际字段值，必须使用枚举类型中定义的值
- 争议阶段（dispute_stage）是用于描述争议场景的标签，可以自由定义
- 一个任务状态可以对应一个争议阶段，用于在仲裁工单中标识争议发生的环节

### 修复提交
Commit: adfbd5b - 修复仲裁功能任务状态枚举值错误

---

## 可申请仲裁的场景

### 场景1：任务进行中（in_progress）

**发布者可申请仲裁的情况**：
- 创作者不按要求制作视频
- 创作者沟通困难，长时间不回应
- 创作者态度恶劣，拒绝配合
- 创作者无故拖延进度

**创作者可申请仲裁的情况**：
- 发布者需求描述不明确
- 发布者频繁修改需求
- 发布者提出不合理要求
- 发布者拒绝支付约定费用

### 场景2：作品已提交（submitted）

**发布者可申请仲裁的情况**：
- 作品质量明显不符合要求
- 作品内容与需求描述严重不符
- 创作者提交的作品存在明显瑕疵
- 创作者拒绝按要求修改

**创作者可申请仲裁的情况**：
- 发布者恶意拒绝验收
- 发布者提出超出原需求的修改要求
- 发布者无理由拒绝验收
- 发布者拖延验收时间

---

## 功能验证清单

### ✅ 数据库层
- [x] `can_apply_dispute` 函数使用正确的字段名
- [x] `can_apply_dispute` 函数使用正确的状态枚举值
- [x] `create_task_dispute` 函数使用正确的字段名
- [x] `create_task_dispute` 函数使用正确的状态枚举值
- [x] 函数注释已更新

### ✅ API层
- [x] `dispute.ts` 类型定义正确
- [x] `DisputeStage` 类型注释已更新
- [x] API 函数调用参数正确

### ✅ 前端组件层
- [x] `DisputeButton` 组件状态映射正确
- [x] `TaskDetailPage` 组件状态条件正确
- [x] 组件注释已更新

### ✅ 代码质量
- [x] Lint 检查通过
- [x] TypeScript 类型检查通过
- [x] 代码已提交到 Git

---

## 测试步骤

### 1. 测试任务进行中状态
1. 创建一个任务并匹配创作者
2. 任务状态变为 `in_progress`
3. 访问任务详情页
4. 检查"申请仲裁"按钮是否可点击（不是灰色）
5. 点击按钮，检查是否能打开仲裁申请对话框
6. 填写表单并提交，检查是否能成功创建仲裁工单

### 2. 测试作品已提交状态
1. 创作者提交作品
2. 任务状态变为 `submitted`
3. 访问任务详情页
4. 检查"申请仲裁"按钮是否可点击（不是灰色）
5. 点击按钮，检查是否能打开仲裁申请对话框
6. 填写表单并提交，检查是否能成功创建仲裁工单

### 3. 测试其他状态
1. 任务状态为 `published`（已发布）
2. 访问任务详情页
3. 检查"申请仲裁"按钮是否不显示或显示为灰色
4. 鼠标悬停在按钮上，检查是否显示"当前任务状态不允许申请仲裁"

### 4. 测试权限控制
1. 以非任务参与方的身份访问任务详情页
2. 检查"申请仲裁"按钮是否不显示
3. 以任务参与方的身份访问
4. 检查"申请仲裁"按钮是否显示

### 5. 测试重复申请限制
1. 申请一次仲裁
2. 在仲裁未解决前，再次访问任务详情页
3. 检查"申请仲裁"按钮是否显示为灰色
4. 鼠标悬停在按钮上，检查是否显示"该任务已有未解决的仲裁申请"

---

## 常见问题

### Q1: 为什么只有 in_progress 和 submitted 状态可以申请仲裁？

**A**: 
- `published` 状态：任务刚发布，还没有匹配创作者，不存在争议
- `in_progress` 状态：任务进行中，可能产生制作、沟通等争议 ✅
- `submitted` 状态：作品已提交，可能产生验收、质量等争议 ✅
- `completed` 状态：任务已完成，双方已确认，不应再申请仲裁
- `cancelled` 状态：任务已取消，不需要仲裁

### Q2: 如果任务完成后发现问题怎么办？

**A**: 
- 任务完成后有评价环节，可以在评价中说明问题
- 如果是严重问题，可以联系客服处理
- 未来可以考虑增加"售后仲裁"功能

### Q3: 争议阶段（dispute_stage）有什么用？

**A**: 
- 帮助管理员快速了解争议发生在哪个环节
- 用于统计分析不同阶段的争议类型和频率
- 为未来优化流程提供数据支持

### Q4: 为什么不使用任务状态作为争议阶段？

**A**: 
- 任务状态是数据库枚举类型，不能随意修改
- 争议阶段是业务概念，可以灵活定义
- 一个任务状态可能对应多个争议场景
- 分离关注点，便于维护和扩展

---

## 总结

通过两次修复，解决了仲裁功能的两个关键问题：
1. **字段名错误**：`creator_id` → `selected_creator_id`
2. **状态枚举值错误**：使用了不存在的状态值 → 使用实际的枚举值

核心教训：
- 在使用数据库字段前，先确认字段名是否正确
- 在使用枚举类型前，先查询枚举值的定义
- 区分数据库字段和业务概念，避免混淆
- 充分利用控制台日志和错误信息进行调试

现在仲裁功能应该可以正常工作了！
