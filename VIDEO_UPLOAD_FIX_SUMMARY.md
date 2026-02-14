# 视频上传大小限制修复 - 快速参考

## 问题
上传70MB+的参考视频时任务发布失败，错误：`The object exceeded the maximum allowed size`

## 根本原因
Supabase 免费版/当前版本的 Storage 服务有 **50MB** 的硬限制，无法通过数据库配置突破。

## 解决方案

### 1. 调整前端文件大小限制为 50MB（✅ 已完成）

#### 文件选择时校验
```typescript
// 50MB限制（匹配 Supabase 实际限制）
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const oversizedFiles = files.filter(file => file.size > MAX_VIDEO_SIZE);
if (oversizedFiles.length > 0) {
  toast.error(`视频文件过大，单个视频不能超过50MB。建议使用参考链接功能添加大文件视频链接。`);
  return;
}
```

#### 提交时二次校验
```typescript
for (const video of referenceVideos) {
  if (video.size > MAX_VIDEO_SIZE) {
    const sizeMB = (video.size / (1024 * 1024)).toFixed(2);
    toast.error(`参考视频"${video.name}"过大（${sizeMB}MB），单个视频不能超过50MB。建议使用参考链接功能添加大文件视频链接。`);
    return;
  }
}
```

### 2. 优化错误处理（✅ 已完成）

```typescript
try {
  const url = await uploadVideo(file, user.id);
  videoUrls.push(url);
} catch (uploadError: any) {
  if (uploadError.message.includes('exceeded the maximum allowed size')) {
    toast.error(`视频"${file.name}"上传失败：文件过大（${sizeMB}MB），单个视频不能超过50MB。建议使用参考链接功能添加大文件视频链接（如抖音、B站等平台链接）。`);
  }
  // ...
}
```

### 3. UI 优化（✅ 已完成）

```tsx
<div className="flex items-center justify-between">
  <Label>参考视频（最多3个，每个≤50MB）</Label>
  <span className="text-xs text-muted-foreground">
    💡 大文件建议使用参考链接
  </span>
</div>
```

### 4. 用户指引（✅ 已完成）

- 在错误提示中明确建议使用参考链接功能
- 在 UI 上添加提示："大文件建议使用参考链接"
- 引导用户使用抖音、B站等平台链接来分享大文件视频

## 测试要点

| 文件大小 | 预期结果 |
|---------|---------|
| 5MB | ✅ 上传成功 |
| 30MB | ✅ 上传成功 |
| 49MB | ✅ 上传成功 |
| 51MB | ❌ 文件选择时被拦截，提示使用参考链接 |
| 75MB | ❌ 文件选择时被拦截，提示使用参考链接 |

## 替代方案：参考链接功能

用户可以使用参考链接功能来添加大文件视频：
1. 将视频上传到抖音、B站、YouTube 等平台
2. 复制视频链接
3. 在"参考链接"区域粘贴链接
4. 创作者可以直接访问链接查看参考视频

**优势**：
- ✅ 无文件大小限制
- ✅ 无需等待上传时间
- ✅ 节省存储空间
- ✅ 视频播放更流畅（使用平台的 CDN）

## 修改文件

- ✅ `src/pages/PublishTaskPage.tsx` - 修改文件大小限制和错误提示
- ✅ `VIDEO_UPLOAD_FIX_SUMMARY.md` - 更新文档

## 技术说明

### Supabase Storage 限制

根据实际测试，当前 Supabase 项目的 Storage 服务有以下限制：
- **实际限制**：50MB（硬限制，无法通过配置突破）
- **数据库配置**：虽然可以在 `storage.buckets` 表中设置 `file_size_limit` 为更大的值，但 Storage API 层面仍然会强制执行 50MB 限制

### 未来升级方案

如果需要支持更大的文件上传，可以考虑：
1. **升级 Supabase 计划**：付费版可能支持更大的文件
2. **使用外部存储服务**：如阿里云 OSS、腾讯云 COS 等
3. **实现文件压缩**：在前端压缩视频后再上传
4. **分片上传**：将大文件分片上传后在服务端合并

## 验收标准

- ✅ 文件大小限制调整为 50MB
- ✅ 超过 50MB 的文件会被立即拦截
- ✅ 错误提示中包含使用参考链接的建议
- ✅ UI 上显示"大文件建议使用参考链接"提示
- ✅ 用户可以通过参考链接功能添加大文件视频
- ✅ 代码通过 lint 检查
