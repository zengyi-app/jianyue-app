# 修复上传大体积参考视频导致任务发布失败的问题 - 测试文档

## 问题描述

### 原始问题
- **现象**：上传约70MB的参考视频时，任务发布失败
- **错误信息**：`StorageApiError: The object exceeded the maximum allowed size`
- **原因**：Supabase Storage 默认文件大小限制为50MB，导致大文件上传失败

### 影响范围
- 用户无法发布包含大体积参考视频的任务
- 前端没有明确的错误提示
- 整个任务发布流程被中断

## 修复方案

### 1. 调整存储服务文件大小限制

**修改内容**：
- 创建新的 migration：`update_video_bucket_file_size_limit.sql`
- 将视频存储桶（`app-8htwje2398u9_videos`）的文件大小限制从默认50MB提高到 **200MB**
- 同时设置图片存储桶（`app-8htwje2398u9_images`）的文件大小限制为 **10MB**

**SQL 语句**：
```sql
-- 更新视频存储桶的文件大小限制为 200MB
UPDATE storage.buckets
SET file_size_limit = 209715200  -- 200MB = 200 * 1024 * 1024 bytes
WHERE id = 'app-8htwje2398u9_videos';

-- 同时更新图片存储桶的文件大小限制为 10MB（保持合理限制）
UPDATE storage.buckets
SET file_size_limit = 10485760  -- 10MB = 10 * 1024 * 1024 bytes
WHERE id = 'app-8htwje2398u9_images';
```

### 2. 前端增加文件大小校验

**修改位置**：`src/pages/PublishTaskPage.tsx`

#### 2.1 文件选择时的即时校验

**修改前**：
```typescript
const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const files = Array.from(e.target.files || []);
  
  // 检查文件大小
  const oversizedFiles = files.filter(file => file.size > 100 * 1024 * 1024);
  if (oversizedFiles.length > 0) {
    toast.error('视频文件不能超过100MB');
    return;
  }
  // ...
};
```

**修改后**：
```typescript
const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const files = Array.from(e.target.files || []);
  
  // 检查文件大小（200MB限制）
  const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB
  const oversizedFiles = files.filter(file => file.size > MAX_VIDEO_SIZE);
  if (oversizedFiles.length > 0) {
    const fileNames = oversizedFiles.map(f => {
      const sizeMB = (f.size / (1024 * 1024)).toFixed(2);
      return `${f.name}（${sizeMB}MB）`;
    }).join('、');
    toast.error(`以下视频文件过大，单个视频不能超过200MB：${fileNames}`);
    return;
  }
  // ...
};
```

**改进点**：
- ✅ 限制从100MB提高到200MB
- ✅ 显示具体的文件名和大小
- ✅ 支持多个文件同时校验

#### 2.2 提交时的二次校验

在 `handleSubmit` 函数中添加：
```typescript
// 验证参考视频文件大小（200MB限制）
const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB
for (const video of referenceVideos) {
  if (video.size > MAX_VIDEO_SIZE) {
    const sizeMB = (video.size / (1024 * 1024)).toFixed(2);
    toast.error(`参考视频"${video.name}"过大（${sizeMB}MB），单个视频不能超过200MB`);
    return;
  }
}
```

**改进点**：
- ✅ 双重校验，确保不会遗漏
- ✅ 明确显示文件名和大小
- ✅ 阻止提交，避免浪费时间

### 3. 优化错误处理流程

**修改位置**：`executePublish` 函数中的视频上传逻辑

**修改前**：
```typescript
// 上传参考视频
const videoUrls: string[] = [];
for (let i = 0; i < referenceVideos.length; i++) {
  const file = referenceVideos[i];
  setUploadProgress(((i + 1) / referenceVideos.length) * 100);
  const url = await uploadVideo(file, user.id);
  videoUrls.push(url);
}
```

**修改后**：
```typescript
// 上传参考视频
const videoUrls: string[] = [];
for (let i = 0; i < referenceVideos.length; i++) {
  const file = referenceVideos[i];
  setUploadProgress(((i + 1) / referenceVideos.length) * 100);
  
  try {
    const url = await uploadVideo(file, user.id);
    videoUrls.push(url);
  } catch (uploadError: any) {
    console.error('视频上传失败:', uploadError);
    
    // 解析错误信息
    let errorMessage = '视频上传失败';
    if (uploadError?.message) {
      if (uploadError.message.includes('exceeded the maximum allowed size')) {
        const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
        errorMessage = `视频"${file.name}"上传失败：文件过大（${sizeMB}MB），单个视频不能超过200MB`;
      } else if (uploadError.message.includes('Invalid MIME type')) {
        errorMessage = `视频"${file.name}"上传失败：不支持的文件格式`;
      } else {
        errorMessage = `视频"${file.name}"上传失败：${uploadError.message}`;
      }
    }
    
    toast.error(errorMessage);
    setLoading(false);
    setUploadProgress(0);
    return;
  }
}
```

**改进点**：
- ✅ 捕获上传错误，避免整个流程崩溃
- ✅ 解析具体的错误类型（文件过大、格式不支持等）
- ✅ 显示友好的错误提示
- ✅ 重置加载状态和进度条

### 4. UI 优化

**修改位置**：参考视频上传区域

**修改前**：
```tsx
<Label>参考视频（最多3个，每个≤100MB）</Label>
<div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
  <span className="flex-1 text-sm truncate">{file.name}</span>
  <Button>...</Button>
</div>
```

**修改后**：
```tsx
<Label>参考视频（最多3个，每个≤200MB）</Label>
<div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
  <span className="flex-1 text-sm truncate">
    {file.name}
    <span className="text-xs text-muted-foreground ml-2">
      ({(file.size / (1024 * 1024)).toFixed(2)}MB)
    </span>
  </span>
  <Button>...</Button>
</div>
```

**改进点**：
- ✅ 更新标签提示为200MB
- ✅ 显示每个文件的实际大小
- ✅ 用户可以直观看到文件大小是否合理

## 测试用例

### 测试用例 1：上传小文件（正常情况）

**操作步骤**：
1. 打开任务发布页面
2. 选择一个5MB的视频文件
3. 点击"发布任务"

**预期结果**：
- ✅ 文件选择成功
- ✅ 显示文件名和大小（5.00MB）
- ✅ 任务发布成功
- ✅ 视频上传成功

---

### 测试用例 2：上传中等大小文件（70MB）

**操作步骤**：
1. 打开任务发布页面
2. 选择一个70MB的视频文件
3. 点击"发布任务"

**预期结果**：
- ✅ 文件选择成功
- ✅ 显示文件名和大小（70.00MB）
- ✅ 任务发布成功
- ✅ 视频上传成功
- ✅ 上传进度条正常显示

---

### 测试用例 3：上传接近限制的文件（190MB）

**操作步骤**：
1. 打开任务发布页面
2. 选择一个190MB的视频文件
3. 点击"发布任务"

**预期结果**：
- ✅ 文件选择成功
- ✅ 显示文件名和大小（190.00MB）
- ✅ 任务发布成功
- ✅ 视频上传成功

---

### 测试用例 4：上传超过限制的文件（210MB）- 文件选择时拦截

**操作步骤**：
1. 打开任务发布页面
2. 选择一个210MB的视频文件

**预期结果**：
- ✅ 文件选择失败
- ✅ 显示错误提示：`以下视频文件过大，单个视频不能超过200MB：video.mp4（210.00MB）`
- ✅ 文件未被添加到列表
- ✅ 用户可以重新选择其他文件

---

### 测试用例 5：上传超过限制的文件（250MB）- 提交时拦截

**操作步骤**：
1. 假设文件选择时的校验被绕过（理论情况）
2. 点击"发布任务"

**预期结果**：
- ✅ 提交被拦截
- ✅ 显示错误提示：`参考视频"video.mp4"过大（250.00MB），单个视频不能超过200MB`
- ✅ 任务未发布
- ✅ 用户可以删除文件并重新选择

---

### 测试用例 6：同时上传多个文件，其中一个超限

**操作步骤**：
1. 打开任务发布页面
2. 同时选择3个文件：50MB、100MB、220MB

**预期结果**：
- ✅ 文件选择失败
- ✅ 显示错误提示：`以下视频文件过大，单个视频不能超过200MB：video3.mp4（220.00MB）`
- ✅ 所有文件都未被添加（包括符合要求的）
- ✅ 用户需要重新选择符合要求的文件

---

### 测试用例 7：上传失败时的错误处理

**操作步骤**：
1. 打开任务发布页面
2. 选择一个100MB的视频文件
3. 模拟网络错误或存储服务错误
4. 点击"发布任务"

**预期结果**：
- ✅ 显示上传进度条
- ✅ 上传失败时显示具体错误信息
- ✅ 加载状态被重置
- ✅ 进度条被重置为0
- ✅ 用户可以重新尝试

---

### 测试用例 8：不上传任何视频

**操作步骤**：
1. 打开任务发布页面
2. 不上传任何参考视频
3. 点击"发布任务"

**预期结果**：
- ✅ 任务发布成功
- ✅ 没有视频上传步骤
- ✅ 流程正常完成

---

### 测试用例 9：上传3个符合要求的视频

**操作步骤**：
1. 打开任务发布页面
2. 依次选择3个视频：50MB、100MB、150MB
3. 点击"发布任务"

**预期结果**：
- ✅ 所有文件选择成功
- ✅ 显示3个文件的名称和大小
- ✅ 任务发布成功
- ✅ 3个视频依次上传成功
- ✅ 上传进度条正确显示（33%、66%、100%）

---

### 测试用例 10：删除已选择的文件

**操作步骤**：
1. 打开任务发布页面
2. 选择一个100MB的视频文件
3. 点击删除按钮
4. 重新选择一个50MB的视频文件
5. 点击"发布任务"

**预期结果**：
- ✅ 第一个文件被成功删除
- ✅ 第二个文件被成功添加
- ✅ 任务发布成功
- ✅ 只上传第二个文件

---

## 技术细节

### 文件大小计算

```typescript
// 200MB = 200 * 1024 * 1024 bytes = 209715200 bytes
const MAX_VIDEO_SIZE = 200 * 1024 * 1024;

// 显示文件大小（保留2位小数）
const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
```

### 错误类型识别

```typescript
if (uploadError.message.includes('exceeded the maximum allowed size')) {
  // 文件过大错误
} else if (uploadError.message.includes('Invalid MIME type')) {
  // 文件格式错误
} else {
  // 其他错误
}
```

### 多文件校验

```typescript
const oversizedFiles = files.filter(file => file.size > MAX_VIDEO_SIZE);
if (oversizedFiles.length > 0) {
  // 显示所有超限文件的名称和大小
  const fileNames = oversizedFiles.map(f => {
    const sizeMB = (f.size / (1024 * 1024)).toFixed(2);
    return `${f.name}（${sizeMB}MB）`;
  }).join('、');
  toast.error(`以下视频文件过大，单个视频不能超过200MB：${fileNames}`);
}
```

## 相关文件

- `supabase/migrations/update_video_bucket_file_size_limit.sql` - 数据库 migration
- `src/pages/PublishTaskPage.tsx` - 任务发布页面
- `src/db/api.ts` - 文件上传 API

## 验收标准

- ✅ Supabase Storage 视频存储桶的文件大小限制已更新为200MB
- ✅ 文件选择时会立即校验文件大小，超过200MB的文件会被拦截
- ✅ 提交时会二次校验文件大小，确保不会遗漏
- ✅ 上传失败时会显示具体的错误信息（文件过大、格式不支持等）
- ✅ UI 上显示每个文件的实际大小
- ✅ 标签提示已更新为200MB
- ✅ 所有测试用例通过
- ✅ 代码通过 lint 检查

## 总结

通过以下三个层面的修复，彻底解决了上传大体积参考视频导致任务发布失败的问题：

1. **后端层面**：将 Supabase Storage 的文件大小限制从50MB提高到200MB
2. **前端校验层面**：在文件选择和提交时进行双重校验，提前拦截超限文件
3. **用户体验层面**：优化错误提示，显示具体的文件名和大小，帮助用户快速定位问题

现在用户可以顺利上传最大200MB的参考视频，同时在超限时会收到清晰的错误提示，避免浪费时间等待上传失败。
