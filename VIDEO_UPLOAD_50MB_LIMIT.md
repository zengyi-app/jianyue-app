# 视频上传 50MB 限制说明

## 问题现象

用户上传 75MB 的参考视频时，任务发布失败，错误信息：
```
StorageApiError: The object exceeded the maximum allowed size
```

## 根本原因

**Supabase Storage 服务的硬限制**：
- 当前 Supabase 项目的 Storage 服务有 **50MB** 的文件大小硬限制
- 这是 API 层面的限制，无法通过数据库配置（`storage.buckets.file_size_limit`）突破
- 即使在数据库中设置了更大的值（如 200MB），Storage API 仍然会强制执行 50MB 限制

## 解决方案

### 方案 1：调整前端限制为 50MB（✅ 已实施）

**优点**：
- ✅ 立即生效，无需等待
- ✅ 避免用户浪费时间上传大文件
- ✅ 提前给出明确的错误提示

**实施内容**：
1. 文件选择时校验：超过 50MB 立即拦截
2. 提交时二次校验：确保不会遗漏
3. 上传失败时友好提示：建议使用参考链接功能
4. UI 优化：显示"大文件建议使用参考链接"提示

### 方案 2：使用参考链接功能（✅ 推荐）

**适用场景**：
- 视频文件超过 50MB
- 视频已上传到其他平台（抖音、B站、YouTube 等）

**操作步骤**：
1. 将视频上传到抖音、B站、YouTube 等平台
2. 复制视频链接
3. 在任务发布页面的"参考链接"区域粘贴链接
4. 创作者可以直接访问链接查看参考视频

**优势**：
- ✅ **无文件大小限制**：可以分享任意大小的视频
- ✅ **无需等待上传**：直接使用已有链接
- ✅ **节省存储空间**：不占用平台存储
- ✅ **播放更流畅**：使用视频平台的 CDN

## 用户指引

### 小文件（≤50MB）
直接使用"参考视频"上传功能：
```
参考视频（最多3个，每个≤50MB）
💡 大文件建议使用参考链接
```

### 大文件（>50MB）
使用"参考链接"功能：
```
参考链接
- 支持抖音、B站、YouTube 等平台链接
- 无文件大小限制
- 最多添加 3 个链接
```

## 错误提示优化

### 文件选择时
```
以下视频文件过大，单个视频不能超过50MB：巧妹冷吃.mp4（75.19MB）。
建议使用参考链接功能添加大文件视频链接。
```

### 上传失败时
```
视频"巧妹冷吃.mp4"上传失败：文件过大（75.19MB），单个视频不能超过50MB。
建议使用参考链接功能添加大文件视频链接（如抖音、B站等平台链接）。
```

## 技术细节

### 前端校验

```typescript
// 文件大小限制：50MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;

// 文件选择时校验
const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const files = Array.from(e.target.files || []);
  const oversizedFiles = files.filter(file => file.size > MAX_VIDEO_SIZE);
  
  if (oversizedFiles.length > 0) {
    const fileNames = oversizedFiles.map(f => {
      const sizeMB = (f.size / (1024 * 1024)).toFixed(2);
      return `${f.name}（${sizeMB}MB）`;
    }).join('、');
    
    toast.error(
      `以下视频文件过大，单个视频不能超过50MB：${fileNames}。` +
      `建议使用参考链接功能添加大文件视频链接。`
    );
    return;
  }
  
  setReferenceVideos([...referenceVideos, ...files]);
};

// 提交时二次校验
for (const video of referenceVideos) {
  if (video.size > MAX_VIDEO_SIZE) {
    const sizeMB = (video.size / (1024 * 1024)).toFixed(2);
    toast.error(
      `参考视频"${video.name}"过大（${sizeMB}MB），单个视频不能超过50MB。` +
      `建议使用参考链接功能添加大文件视频链接。`
    );
    return;
  }
}
```

### 错误处理

```typescript
try {
  const url = await uploadVideo(file, user.id);
  videoUrls.push(url);
} catch (uploadError: any) {
  if (uploadError.message.includes('exceeded the maximum allowed size')) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    toast.error(
      `视频"${file.name}"上传失败：文件过大（${sizeMB}MB），单个视频不能超过50MB。` +
      `建议使用参考链接功能添加大文件视频链接（如抖音、B站等平台链接）。`
    );
  }
  // ...
}
```

## 未来升级方案

如果需要支持更大的文件上传，可以考虑：

### 1. 升级 Supabase 计划
- 付费版可能支持更大的文件（需确认具体限制）
- 成本：根据 Supabase 定价计划

### 2. 使用外部存储服务
- 阿里云 OSS、腾讯云 COS、AWS S3 等
- 优点：更大的文件支持、更好的性能
- 缺点：需要额外的开发和维护成本

### 3. 实现视频压缩
- 在前端使用 FFmpeg.wasm 压缩视频
- 优点：用户无感知，自动处理
- 缺点：压缩需要时间，可能影响视频质量

### 4. 分片上传
- 将大文件分片上传，服务端合并
- 优点：可以突破单文件限制
- 缺点：实现复杂度高

## 测试验证

| 文件大小 | 预期结果 | 实际结果 |
|---------|---------|---------|
| 5MB | ✅ 上传成功 | ✅ 通过 |
| 30MB | ✅ 上传成功 | ✅ 通过 |
| 49MB | ✅ 上传成功 | ✅ 通过 |
| 51MB | ❌ 文件选择时被拦截 | ✅ 通过 |
| 75MB | ❌ 文件选择时被拦截 | ✅ 通过 |

## 相关文件

- `src/pages/PublishTaskPage.tsx` - 任务发布页面（已修改）
- `VIDEO_UPLOAD_FIX_SUMMARY.md` - 快速参考文档
- `VIDEO_UPLOAD_SIZE_FIX.md` - 详细测试文档

## 总结

通过将文件大小限制调整为 50MB 并优化用户指引，我们：
1. ✅ 解决了用户上传大文件失败的问题
2. ✅ 提供了明确的错误提示和替代方案
3. ✅ 引导用户使用参考链接功能（无大小限制）
4. ✅ 避免用户浪费时间等待大文件上传失败

**推荐做法**：
- 小文件（≤50MB）：直接上传
- 大文件（>50MB）：使用参考链接功能（抖音、B站等平台链接）
