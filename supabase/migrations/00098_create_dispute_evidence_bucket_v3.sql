
-- 创建仲裁证据存储桶
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'app-8htwje2398u9_dispute_evidence',
  'app-8htwje2398u9_dispute_evidence',
  true,
  52428800, -- 50MB
  ARRAY[
    'image/jpeg',
    'image/jpg', 
    'image/png',
    'image/gif',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-msvideo'
  ]::text[]
)
ON CONFLICT (id) DO NOTHING;

-- 删除可能存在的旧策略
DROP POLICY IF EXISTS "允许认证用户上传仲裁证据" ON storage.objects;
DROP POLICY IF EXISTS "允许所有人查看仲裁证据" ON storage.objects;
DROP POLICY IF EXISTS "允许用户删除自己上传的仲裁证据" ON storage.objects;

-- 设置存储桶的访问策略
-- 1. 允许所有认证用户上传文件
CREATE POLICY "允许认证用户上传仲裁证据"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'app-8htwje2398u9_dispute_evidence');

-- 2. 允许所有人查看文件（因为 bucket 是 public 的）
CREATE POLICY "允许所有人查看仲裁证据"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'app-8htwje2398u9_dispute_evidence');

-- 3. 允许用户删除自己上传的文件
CREATE POLICY "允许用户删除自己上传的仲裁证据"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'app-8htwje2398u9_dispute_evidence' AND owner::text = auth.uid()::text);
