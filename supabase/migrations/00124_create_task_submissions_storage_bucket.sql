
-- 创建任务作品提交专用存储桶
-- 支持视频文件上传，最大 1GB

-- 1. 创建存储桶
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'app-8htwje2398u9_task_submissions',
  'app-8htwje2398u9_task_submissions',
  true,
  1073741824, -- 1GB = 1024 * 1024 * 1024 bytes
  ARRAY[
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-msvideo',
    'video/mpeg',
    'video/x-matroska',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- 2. 设置存储桶策略：允许认证用户上传
CREATE POLICY "认证用户可以上传作品文件"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'app-8htwje2398u9_task_submissions'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- 3. 设置存储桶策略：允许所有人查看（公开访问）
CREATE POLICY "所有人可以查看作品文件"
ON storage.objects
FOR SELECT
TO public
USING (
  bucket_id = 'app-8htwje2398u9_task_submissions'
);

-- 4. 设置存储桶策略：允许上传者删除自己的文件
CREATE POLICY "用户可以删除自己的作品文件"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'app-8htwje2398u9_task_submissions'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

COMMENT ON TABLE storage.buckets IS '任务作品提交存储桶，支持最大 1GB 的视频文件上传';
