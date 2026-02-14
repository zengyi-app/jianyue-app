# 任务报名截止时间优化 - 测试文档

## 优化内容

### 改进前
- 使用日历选择器设置截止日期
- 用户容易只选日期不选时间，导致默认截止时间为当天00:00
- 实际报名窗口远短于预期
- 绝对日期的交互对用户不够友好

### 改进后
- 使用"报名时长（小时）"数字输入框
- 默认值：48小时
- 取值范围：1~168小时（1小时~7天）
- 步长：1小时
- 系统自动计算绝对截止时间（发布时间 + 小时数）
- 在任务详情页、列表页展示友好的截止时间文本

## 修改内容

### 1. 发布任务页面 (`PublishTaskPage.tsx`)

**修改前**：
```tsx
<Label htmlFor="deadline">截止日期 *</Label>
<Input
  id="deadline"
  type="date"
  value={formData.deadline}
  onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
  min={new Date().toISOString().split('T')[0]}
  required
/>
```

**修改后**：
```tsx
<Label htmlFor="application-duration">
  报名时长（小时）*
</Label>
<Input
  id="application-duration"
  type="number"
  placeholder="48"
  value={applicationDurationHours}
  onChange={(e) => {
    const value = parseInt(e.target.value);
    // 验证范围：1~168小时
    if (value < 1) {
      toast.error('报名时长不能小于1小时');
      setApplicationDurationHours(1);
      return;
    }
    if (value > 168) {
      toast.error('报名时长不能超过168小时（7天）');
      setApplicationDurationHours(168);
      return;
    }
    setApplicationDurationHours(value);
  }}
  min="1"
  max="168"
  step="1"
  required
/>
<p className="text-xs text-muted-foreground">
  任务发布后，创作者可以在此时间内申请接取任务（1~168小时，默认48小时）
</p>
{applicationDurationHours > 0 && (
  <p className="text-xs text-primary">
    报名截止时间：{new Date(Date.now() + applicationDurationHours * 60 * 60 * 1000).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })}
  </p>
)}
```

**提交逻辑修改**：
```tsx
// 计算绝对截止时间：当前时间 + 报名时长（小时）
const deadlineDate = new Date();
deadlineDate.setHours(deadlineDate.getHours() + applicationDurationHours);

const newTask = await createTask({
  // ...
  deadline: deadlineDate.toISOString(),
  // ...
});
```

### 2. 时间工具函数 (`src/utils/time.ts`)

新建文件，提供以下函数：

- **formatDeadline(deadline)**: 格式化截止时间，显示"12月25日 14:30（剩余5小时）"
- **formatDeadlineShort(deadline)**: 简短版本，只显示"剩余5小时"
- **getRemainingHours(deadline)**: 计算剩余小时数
- **isDeadlineSoon(deadline)**: 判断是否即将截止（剩余时间少于24小时）
- **isDeadlinePassed(deadline)**: 判断是否已截止

### 3. 任务详情页 (`TaskDetailPage.tsx`)

**修改前**：
```tsx
<div className="space-y-1">
  <div className="text-sm text-muted-foreground">截止日期</div>
  <div className="flex items-center gap-1 font-semibold">
    <Clock className="w-4 h-4" />
    <span>{new Date(task.deadline).toLocaleDateString()}</span>
  </div>
</div>
```

**修改后**：
```tsx
<div className="space-y-1">
  <div className="text-sm text-muted-foreground">报名截止</div>
  <div className="flex items-center gap-1 font-semibold">
    <Clock className="w-4 h-4" />
    <span className={cn(
      isDeadlinePassed(task.deadline) && "text-muted-foreground",
      isDeadlineSoon(task.deadline) && "text-destructive"
    )}>
      {formatDeadline(task.deadline)}
    </span>
  </div>
</div>
```

### 4. 任务列表页 (`TasksPage.tsx`)

**修改前**：
```tsx
<div className="flex items-center gap-1 text-muted-foreground">
  <Clock className="w-4 h-4" />
  <span>{new Date(task.deadline).toLocaleDateString()}</span>
</div>
```

**修改后**：
```tsx
<div className={cn(
  "flex items-center gap-1",
  isDeadlinePassed(task.deadline) && "text-muted-foreground",
  isDeadlineSoon(task.deadline) && "text-destructive"
)}>
  <Clock className="w-4 h-4" />
  <span>{formatDeadlineShort(task.deadline)}</span>
</div>
```

### 5. 专区页面 (`ZonePage.tsx`)

同样的修改，使用 `formatDeadlineShort` 和颜色标识。

## 测试用例

### 测试用例 1：默认值测试
**步骤**：
1. 登录系统
2. 点击"发布任务"
3. 查看"报名时长"字段

**预期结果**：
- ✅ 默认值为 48 小时
- ✅ 下方显示预计截止时间（当前时间 + 48小时）

### 测试用例 2：最小值测试
**步骤**：
1. 在"报名时长"字段输入 0
2. 失去焦点

**预期结果**：
- ✅ 提示"报名时长不能小于1小时"
- ✅ 自动回弹为 1

### 测试用例 3：最大值测试
**步骤**：
1. 在"报名时长"字段输入 200
2. 失去焦点

**预期结果**：
- ✅ 提示"报名时长不能超过168小时（7天）"
- ✅ 自动回弹为 168

### 测试用例 4：正常值测试
**步骤**：
1. 在"报名时长"字段输入 72
2. 查看下方提示

**预期结果**：
- ✅ 显示"报名截止时间：XX月XX日 XX:XX"（当前时间 + 72小时）
- ✅ 时间格式正确，包含年月日时分

### 测试用例 5：发布任务测试
**步骤**：
1. 填写所有必填字段
2. 设置报名时长为 24 小时
3. 提交任务

**预期结果**：
- ✅ 任务发布成功
- ✅ 数据库中 deadline 字段存储的是绝对时间戳
- ✅ 时间戳 = 发布时间 + 24小时

### 测试用例 6：任务详情页展示测试
**步骤**：
1. 发布一个报名时长为 48 小时的任务
2. 进入任务详情页
3. 查看"报名截止"字段

**预期结果**：
- ✅ 显示格式："12月25日 14:30（剩余48小时）"
- ✅ 剩余时间动态计算
- ✅ 如果剩余时间 < 24小时，文字显示为红色
- ✅ 如果已截止，显示"已截止"，文字显示为灰色

### 测试用例 7：任务列表页展示测试
**步骤**：
1. 进入任务广场
2. 查看任务列表中的截止时间

**预期结果**：
- ✅ 显示格式："剩余48小时"（简短版本）
- ✅ 剩余时间 < 24小时时，文字显示为红色
- ✅ 已截止时，显示"已截止"，文字显示为灰色

### 测试用例 8：专区页面展示测试
**步骤**：
1. 进入任意专区页面
2. 查看任务列表中的截止时间

**预期结果**：
- ✅ 显示格式："剩余48小时"
- ✅ 颜色标识正确

### 测试用例 9：即将截止任务测试
**步骤**：
1. 发布一个报名时长为 2 小时的任务
2. 等待 1 小时后查看任务详情

**预期结果**：
- ✅ 显示"剩余1小时"
- ✅ 文字显示为红色（警告色）

### 测试用例 10：已截止任务测试
**步骤**：
1. 发布一个报名时长为 1 小时的任务
2. 等待 1 小时后查看任务详情

**预期结果**：
- ✅ 显示"已截止"
- ✅ 文字显示为灰色
- ✅ 任务状态自动变更（如果有自动取消机制）

## 用户体验改进

### 改进前的问题
1. **操作复杂**：需要选择日期和时间两个步骤
2. **容易出错**：忘记选择时间导致默认00:00
3. **不够直观**：需要计算"今天是几号，3天后是几号"
4. **时间精度问题**：00:00导致报名窗口实际比预期短

### 改进后的优势
1. **操作简单**：只需输入一个数字
2. **不会出错**：有范围限制和自动回弹
3. **直观友好**：直接思考"想让任务开放多少小时"
4. **时间精确**：精确到小时，不会出现00:00的问题
5. **实时预览**：输入后立即显示预计截止时间
6. **友好展示**：列表页和详情页都显示剩余时间

## 与"约定完成时间"的区分

### 报名时长
- **含义**：任务发布后，创作者可以申请接取任务的时间窗口
- **起点**：任务发布时间
- **终点**：报名截止时间
- **影响**：超过截止时间后，创作者无法再申请任务

### 约定完成时间
- **含义**：任务匹配成功后，创作者完成视频制作所需的预期时间
- **起点**：任务匹配成功时间
- **终点**：预计完成时间
- **影响**：影响创作者的按时交付率

## 验收标准

- ✅ 发布任务页面使用数字输入框，默认48小时
- ✅ 输入范围限制为1~168小时
- ✅ 超出范围时提示并自动回弹
- ✅ 实时显示预计截止时间
- ✅ 提交时正确计算绝对时间戳
- ✅ 任务详情页显示友好的截止时间文本
- ✅ 任务列表页显示简短的剩余时间
- ✅ 即将截止时显示红色警告
- ✅ 已截止时显示灰色
- ✅ 所有页面展示一致
- ✅ 代码通过 lint 检查
