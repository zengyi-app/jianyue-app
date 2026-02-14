-- 更新视频存储桶的文件大小限制为 200MB
UPDATE storage.buckets
SET file_size_limit = 209715200  -- 200MB = 200 * 1024 * 1024 bytes
WHERE id = 'app-8htwje2398u9_videos';

-- 同时更新图片存储桶的文件大小限制为 10MB（保持合理限制）
UPDATE storage.buckets
SET file_size_limit = 10485760  -- 10MB = 10 * 1024 * 1024 bytes
WHERE id = 'app-8htwje2398u9_images';