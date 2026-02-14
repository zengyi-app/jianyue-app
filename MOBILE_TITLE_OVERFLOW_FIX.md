# 移动端任务卡片标题溢出修复 - 测试文档

## 问题描述

### 原始问题
在移动端预览模式下，当任务标题过长时，会占用"可申请"状态标签的位置，导致状态标签被挤出屏幕外，用户无法看到任务的申请状态。

### 问题原因
1. **标题未截断**：标题使用 `line-clamp-1` 但在某些情况下仍会溢出
2. **间距不足**：标题和状态标签之间的间距（gap-2）在移动端过小
3. **字体过大**：移动端和桌面端使用相同的字体大小（text-lg）
4. **标签字体过大**：状态标签在移动端字体过大，占用空间多

## 修复方案

### 1. 标题优化
- **使用 `truncate`**：替代 `line-clamp-1`，确保单行截断并显示省略号
- **响应式字体**：移动端使用 `text-base`（16px），桌面端使用 `text-lg`（18px）
- **添加 `overflow-hidden`**：确保容器不会被子元素撑开

### 2. 容器优化
- **增加间距**：将 `gap-2`（8px）改为 `gap-3`（12px），给状态标签更多空间
- **添加 `w-full`**：确保容器占满整个宽度
- **添加 `overflow-hidden`**：防止子元素溢出

### 3. 状态标签优化
- **响应式字体**：移动端使用 `text-[10px]`，桌面端使用 `text-xs`（12px）
- **减小间距**：标签之间的间距从 `gap-2` 改为 `gap-1.5`
- **保持 `shrink-0`**：确保标签不会被压缩

## 修改内容

### 任务列表页 (`TasksPage.tsx`)

**修改前**：
```tsx
<div className="flex items-start justify-between gap-2">
  <CardTitle className="text-lg line-clamp-1 flex-1 min-w-0">{task.title}</CardTitle>
  <div className="flex gap-2 shrink-0">
    <Badge variant={getStatusVariant(task.status)} className="whitespace-nowrap">
      {getStatusText(task.status)}
    </Badge>
    {task.status === 'published' && (
      <Badge variant="secondary" className="whitespace-nowrap">
        {task.applications_count}/{task.max_applications}
      </Badge>
    )}
  </div>
</div>
```

**修改后**：
```tsx
<div className="flex items-start justify-between gap-3 w-full overflow-hidden">
  <CardTitle className="text-base md:text-lg font-bold truncate flex-1 min-w-0">
    {task.title}
  </CardTitle>
  <div className="flex gap-1.5 shrink-0 items-center">
    <Badge variant={getStatusVariant(task.status)} className="whitespace-nowrap text-[10px] md:text-xs">
      {getStatusText(task.status)}
    </Badge>
    {task.status === 'published' && (
      <Badge variant="secondary" className="whitespace-nowrap text-[10px] md:text-xs">
        {task.applications_count}/{task.max_applications}
      </Badge>
    )}
  </div>
</div>
```

### 专区页 (`ZonePage.tsx`)

**修改前**：
```tsx
<div className="flex items-start justify-between gap-2">
  <CardTitle className="text-lg line-clamp-1 flex-1 min-w-0">
    {task.title}
  </CardTitle>
  <Badge
    variant={...}
    className="whitespace-nowrap shrink-0"
  >
    {/* 状态文本 */}
  </Badge>
</div>
```

**修改后**：
```tsx
<div className="flex items-start justify-between gap-3 w-full overflow-hidden">
  <CardTitle className="text-base md:text-lg font-bold truncate flex-1 min-w-0">
    {task.title}
  </CardTitle>
  <Badge
    variant={...}
    className="whitespace-nowrap shrink-0 text-[10px] md:text-xs"
  >
    {/* 状态文本 */}
  </Badge>
</div>
```

## 关键修改点

### 1. 标题容器
- ✅ `gap-2` → `gap-3`：增加间距
- ✅ 添加 `w-full`：确保容器占满宽度
- ✅ 添加 `overflow-hidden`：防止溢出

### 2. 标题文本
- ✅ `text-lg` → `text-base md:text-lg`：响应式字体
- ✅ `line-clamp-1` → `truncate`：更可靠的单行截断
- ✅ 添加 `font-bold`：保持字体粗细一致

### 3. 状态标签
- ✅ 添加 `text-[10px] md:text-xs`：响应式字体
- ✅ `gap-2` → `gap-1.5`：减小标签间距（仅 TasksPage）

## 测试用例

### 测试用例 1：短标题
**标题**：视频制作

**预期结果**：
- ✅ 标题正常显示
- ✅ 状态标签正常显示在右侧
- ✅ 移动端和桌面端均正常

---

### 测试用例 2：中等长度标题
**标题**：企业宣传片制作，需要专业团队

**预期结果**：
- ✅ 标题显示完整或部分截断
- ✅ 状态标签正常显示在右侧
- ✅ 移动端和桌面端均正常

---

### 测试用例 3：超长标题（中文）
**标题**：需要制作一个高质量的企业宣传片，要求专业团队，有丰富的拍摄经验，能够完成从策划到后期的全流程制作

**预期结果**：
- ✅ 标题被截断，显示省略号（...）
- ✅ 状态标签**始终可见**，不会被挤出屏幕
- ✅ 移动端和桌面端均正常

---

### 测试用例 4：超长标题（英文）
**标题**：Professional video production service with experienced team for corporate promotional videos including planning shooting and post-production

**预期结果**：
- ✅ 标题被截断，显示省略号（...）
- ✅ 状态标签**始终可见**，不会被挤出屏幕
- ✅ 移动端和桌面端均正常

---

### 测试用例 5：超长标题（无空格）
**标题**：这是一个非常非常非常非常非常非常非常非常非常非常非常非常非常非常非常非常长的标题

**预期结果**：
- ✅ 标题被截断，显示省略号（...）
- ✅ 状态标签**始终可见**，不会被挤出屏幕
- ✅ 移动端和桌面端均正常

---

### 测试用例 6：移动端（375px 宽度）
**设备**：iPhone SE（375px）

**预期结果**：
- ✅ 标题字体为 16px（text-base）
- ✅ 状态标签字体为 10px（text-[10px]）
- ✅ 标题和状态标签之间有 12px 间距（gap-3）
- ✅ 状态标签始终可见

---

### 测试用例 7：移动端（414px 宽度）
**设备**：iPhone 12 Pro（414px）

**预期结果**：
- ✅ 标题字体为 16px（text-base）
- ✅ 状态标签字体为 10px（text-[10px]）
- ✅ 标题和状态标签之间有 12px 间距（gap-3）
- ✅ 状态标签始终可见

---

### 测试用例 8：平板端（768px 宽度）
**设备**：iPad（768px）

**预期结果**：
- ✅ 标题字体为 18px（text-lg）
- ✅ 状态标签字体为 12px（text-xs）
- ✅ 标题和状态标签之间有 12px 间距（gap-3）
- ✅ 状态标签始终可见

---

### 测试用例 9：桌面端（1920px 宽度）
**设备**：桌面浏览器（1920px）

**预期结果**：
- ✅ 标题字体为 18px（text-lg）
- ✅ 状态标签字体为 12px（text-xs）
- ✅ 标题和状态标签之间有 12px 间距（gap-3）
- ✅ 状态标签始终可见

---

### 测试用例 10：任务列表页（多个状态标签）
**场景**：任务状态为"可申请"，显示两个标签（状态 + 申请人数）

**预期结果**：
- ✅ 两个标签都可见
- ✅ 标签之间有 6px 间距（gap-1.5）
- ✅ 标题被截断，不会挤压标签
- ✅ 移动端和桌面端均正常

---

## 视觉效果对比

### 移动端（375px）

#### 修改前
```
┌─────────────────────────────────────┐
│ 需要制作一个高质量的企业宣传片，要求专业团队，有丰富的拍摄经验，能够完成从策划到后期的全流程制作 [可申请] [5/15]
│                                     │ ← 状态标签被挤出屏幕
└─────────────────────────────────────┘
```

#### 修改后
```
┌─────────────────────────────────────┐
│ 需要制作一个高质量的企业... [可申请] [5/15]
│                                     │ ← 状态标签始终可见
└─────────────────────────────────────┘
```

### 桌面端（1920px）

#### 修改前
```
┌───────────────────────────────────────────────────────────────┐
│ 需要制作一个高质量的企业宣传片，要求专业团队，有丰富的拍摄经验 [可申请] [5/15]
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

#### 修改后
```
┌───────────────────────────────────────────────────────────────┐
│ 需要制作一个高质量的企业宣传片，要求专业团队，有丰富的拍摄经验，能够完成从策划到后期的全流程制作 [可申请] [5/15]
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

## 技术细节

### Tailwind CSS 类说明

#### `truncate`
- 等同于：`overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`
- 作用：单行截断，超出部分显示省略号
- 优势：比 `line-clamp-1` 更可靠

#### `text-base md:text-lg`
- `text-base`：16px（移动端）
- `text-lg`：18px（桌面端，≥768px）
- 作用：响应式字体大小

#### `text-[10px] md:text-xs`
- `text-[10px]`：10px（移动端）
- `text-xs`：12px（桌面端，≥768px）
- 作用：响应式字体大小

#### `gap-3`
- 等同于：`gap: 0.75rem;`（12px）
- 作用：增加标题和状态标签之间的间距

#### `gap-1.5`
- 等同于：`gap: 0.375rem;`（6px）
- 作用：减小状态标签之间的间距

#### `w-full overflow-hidden`
- `w-full`：宽度100%
- `overflow-hidden`：隐藏溢出内容
- 作用：确保容器不会被子元素撑开

## 验收标准

- ✅ 移动端（375px）：标题过长时被截断，状态标签始终可见
- ✅ 移动端（414px）：标题过长时被截断，状态标签始终可见
- ✅ 平板端（768px）：标题过长时被截断，状态标签始终可见
- ✅ 桌面端（1920px）：标题过长时被截断，状态标签始终可见
- ✅ 短标题：正常显示，不截断
- ✅ 中等长度标题：根据屏幕宽度决定是否截断
- ✅ 超长标题：始终被截断，显示省略号
- ✅ 状态标签字体在移动端更小（10px），桌面端正常（12px）
- ✅ 标题字体在移动端更小（16px），桌面端正常（18px）
- ✅ 代码通过 lint 检查
- ✅ 无新增 bug

## 相关页面

- `src/pages/TasksPage.tsx` - 任务列表页
- `src/pages/ZonePage.tsx` - 专区页

## 总结

通过优化标题容器、标题文本和状态标签的样式，成功解决了移动端标题过长导致状态标签被挤出屏幕的问题。关键改进包括：

1. **使用 `truncate` 替代 `line-clamp-1`**：更可靠的单行截断
2. **响应式字体大小**：移动端使用更小的字体，节省空间
3. **增加间距**：给状态标签更多空间
4. **添加容器约束**：防止子元素溢出

这些改进确保了在各种屏幕尺寸和标题长度下，状态标签始终可见，用户体验得到显著提升。
