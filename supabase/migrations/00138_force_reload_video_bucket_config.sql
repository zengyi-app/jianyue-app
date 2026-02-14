-- 强制更新 updated_at 以触发配置重新加载
UPDATE storage.buckets
SET updated_at = NOW()
WHERE id = 'app-8htwje2398u9_videos';

-- 再次确认文件大小限制
UPDATE storage.buckets
SET file_size_limit = 209715200  -- 200MB
WHERE id = 'app-8htwje2398u9_videos' AND (file_size_limit IS NULL OR file_size_limit < 209715200);