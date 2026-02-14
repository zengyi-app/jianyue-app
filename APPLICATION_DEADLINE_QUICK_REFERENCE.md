# 报名截止时间优化 - 快速参考指南

## 使用时间工具函数

### 导入
```tsx
import { 
  formatDeadline, 
  formatDeadlineShort, 
  getRemainingHours,
  isDeadlineSoon, 
  isDeadlinePassed 
} from '@/utils/time';
```

## 常见场景

### 1. 任务详情页 - 完整展示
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

**效果**：
- 正常：`12月25日 14:30（剩余48小时）`
- 即将截止（<24小时）：`12月25日 14:30（剩余5小时）` - 红色
- 已截止：`12月25日 14:30（已截止）` - 灰色

### 2. 任务列表页 - 简短展示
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

**效果**：
- 正常：`剩余48小时`
- 即将截止（<24小时）：`剩余5小时` - 红色
- 已截止：`已截止` - 灰色

### 3. 发布任务 - 报名时长输入
```tsx
const [applicationDurationHours, setApplicationDurationHours] = useState<number>(48);

<Input
  type="number"
  value={applicationDurationHours}
  onChange={(e) => {
    const value = parseInt(e.target.value);
    if (isNaN(value)) {
      setApplicationDurationHours(48);
      return;
    }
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
/>
```

### 4. 实时预览截止时间
```tsx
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

### 5. 提交时计算绝对时间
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

## API 参考

### formatDeadline(deadline)
格式化截止时间，显示完整信息
```tsx
formatDeadline('2024-12-25T14:30:00Z')
// => "12月25日 14:30（剩余48小时）"
// => "12月25日 14:30（已截止）"
```

### formatDeadlineShort(deadline)
格式化截止时间，只显示剩余时间
```tsx
formatDeadlineShort('2024-12-25T14:30:00Z')
// => "剩余48小时"
// => "已截止"
```

### getRemainingHours(deadline)
计算剩余小时数
```tsx
getRemainingHours('2024-12-25T14:30:00Z')
// => 48 (剩余48小时)
// => 0 (已截止)
```

### isDeadlineSoon(deadline)
判断是否即将截止（剩余时间少于24小时）
```tsx
isDeadlineSoon('2024-12-25T14:30:00Z')
// => true (剩余时间 < 24小时)
// => false (剩余时间 >= 24小时)
```

### isDeadlinePassed(deadline)
判断是否已截止
```tsx
isDeadlinePassed('2024-12-25T14:30:00Z')
// => true (已截止)
// => false (未截止)
```

## 颜色标识规则

### 正常状态
- 剩余时间 >= 24小时
- 颜色：默认文字颜色

### 即将截止
- 0 < 剩余时间 < 24小时
- 颜色：红色（`text-destructive`）

### 已截止
- 剩余时间 <= 0
- 颜色：灰色（`text-muted-foreground`）

## 注意事项

### ✅ 应该做的
1. 使用时间工具函数统一格式化截止时间
2. 根据剩余时间添加颜色标识
3. 详情页使用 `formatDeadline`，列表页使用 `formatDeadlineShort`
4. 发布任务时使用报名时长（小时）输入框

### ❌ 不应该做的
1. 直接使用 `new Date(deadline).toLocaleDateString()`
2. 不添加颜色标识
3. 不显示剩余时间
4. 使用日历选择器设置截止日期

## 示例代码

### 完整的任务卡片
```tsx
<Card onClick={() => navigate(`/tasks/${task.id}`)}>
  <CardHeader>
    <CardTitle>{task.title}</CardTitle>
  </CardHeader>
  <CardContent>
    <div className="flex items-center gap-4 text-sm">
      {/* 预算 */}
      <div className="flex items-center gap-1 text-primary font-semibold">
        <DollarSign className="w-4 h-4" />
        <span>¥{task.budget}</span>
      </div>
      
      {/* 截止时间 */}
      <div className={cn(
        "flex items-center gap-1",
        isDeadlinePassed(task.deadline) && "text-muted-foreground",
        isDeadlineSoon(task.deadline) && "text-destructive"
      )}>
        <Clock className="w-4 h-4" />
        <span>{formatDeadlineShort(task.deadline)}</span>
      </div>
    </div>
  </CardContent>
</Card>
```

### 完整的发布任务表单
```tsx
const [applicationDurationHours, setApplicationDurationHours] = useState<number>(48);

<div className="space-y-2">
  <Label htmlFor="application-duration">
    报名时长（小时）*
  </Label>
  <div className="space-y-2">
    <Input
      id="application-duration"
      type="number"
      placeholder="48"
      value={applicationDurationHours}
      onChange={(e) => {
        const value = parseInt(e.target.value);
        if (isNaN(value)) {
          setApplicationDurationHours(48);
          return;
        }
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
  </div>
</div>
```

## 常见问题

### Q: 为什么使用报名时长而不是截止日期？
A: 报名时长更符合用户思维习惯，用户更关心"想让任务开放多少小时"，而不是"具体哪天哪个时间点截止"。同时避免了日历选择器容易遗漏时间的问题。

### Q: 报名时长的范围为什么是1~168小时？
A: 1小时是最小值，确保任务至少有1小时的报名窗口。168小时（7天）是最大值，避免任务长期挂在广场上。

### Q: 如何处理已截止的任务？
A: 使用 `isDeadlinePassed` 判断，已截止的任务显示灰色，并显示"已截止"文本。后端会自动取消超时未匹配的任务。

### Q: 如何处理即将截止的任务？
A: 使用 `isDeadlineSoon` 判断，剩余时间少于24小时的任务显示红色警告，提醒用户尽快申请。

### Q: 后端如何判断任务是否超时？
A: 后端仍使用绝对时间戳进行超时判断，前端只是改变了输入方式和展示方式，后端逻辑保持不变。
