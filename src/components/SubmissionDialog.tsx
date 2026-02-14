import { useState, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Upload, Link as LinkIcon, File, X } from 'lucide-react';
import { toast } from 'sonner';

interface SubmissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (submissionUrl: string, description: string) => Promise<void>;
  onFileUpload?: (file: File) => Promise<string>; // 新增：文件上传回调
  version?: number;
  isResubmit?: boolean;
}

export function SubmissionDialog({
  open,
  onOpenChange,
  onSubmit,
  onFileUpload,
  version = 1,
  isResubmit = false,
}: SubmissionDialogProps) {
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadMode, setUploadMode] = useState<'link' | 'file'>('link');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 处理文件选择
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件大小（1GB）
    const maxSize = 1073741824; // 1GB
    if (file.size > maxSize) {
      toast.error('文件大小超过 1GB 限制');
      return;
    }

    // 验证文件类型
    const allowedTypes = [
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
    ];

    if (!allowedTypes.includes(file.type)) {
      toast.error('不支持的文件类型，请上传视频或图片文件');
      return;
    }

    setSelectedFile(file);
  };

  // 移除选中的文件
  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // 格式化文件大小
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 验证输入
    if (uploadMode === 'link' && !submissionUrl.trim()) {
      toast.error('请输入作品链接');
      return;
    }

    if (uploadMode === 'file' && !selectedFile) {
      toast.error('请选择要上传的文件');
      return;
    }

    setSubmitting(true);
    try {
      let finalUrl = submissionUrl.trim();

      // 如果是文件上传模式，先上传文件
      if (uploadMode === 'file' && selectedFile && onFileUpload) {
        setUploading(true);
        setUploadProgress(0);
        
        // 模拟上传进度
        const progressInterval = setInterval(() => {
          setUploadProgress(prev => {
            if (prev >= 90) {
              clearInterval(progressInterval);
              return 90;
            }
            return prev + 10;
          });
        }, 200);

        try {
          finalUrl = await onFileUpload(selectedFile);
          setUploadProgress(100);
          clearInterval(progressInterval);
        } catch (error) {
          clearInterval(progressInterval);
          throw error;
        } finally {
          setUploading(false);
        }
      }

      await onSubmit(finalUrl, description.trim());
      
      // 成功后重置表单
      setSubmissionUrl('');
      setDescription('');
      setSelectedFile(null);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      onOpenChange(false);
    } catch (error) {
      console.error('提交失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5" />
            {isResubmit ? '重新提交作品' : '提交任务作品'}
          </DialogTitle>
          <DialogDescription>
            {isResubmit 
              ? `这是第 ${version} 版提交，请根据反馈修改后重新提交作品`
              : `这是第 ${version} 版提交，请提交您的作品`
            }
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 提交方式选择 */}
          <Tabs value={uploadMode} onValueChange={(v) => setUploadMode(v as 'link' | 'file')}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="link" className="flex items-center gap-2">
                <LinkIcon className="w-4 h-4" />
                链接提交
              </TabsTrigger>
              <TabsTrigger value="file" className="flex items-center gap-2">
                <Upload className="w-4 h-4" />
                文件上传
              </TabsTrigger>
            </TabsList>

            {/* 链接提交 */}
            <TabsContent value="link" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="submission-url" className="flex items-center gap-2">
                  <LinkIcon className="w-4 h-4" />
                  作品链接 <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="submission-url"
                  type="url"
                  placeholder="https://..."
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  required={uploadMode === 'link'}
                />
                <p className="text-xs text-muted-foreground">
                  支持抖音、快手、百度网盘等平台链接
                </p>
              </div>
            </TabsContent>

            {/* 文件上传 */}
            <TabsContent value="file" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="file-upload" className="flex items-center gap-2">
                  <File className="w-4 h-4" />
                  选择文件 <span className="text-destructive">*</span>
                </Label>
                
                {!selectedFile ? (
                  <div className="border-2 border-dashed rounded-lg p-6 text-center hover:border-primary transition-colors cursor-pointer"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-sm font-medium mb-1">点击选择文件或拖拽文件到此处</p>
                    <p className="text-xs text-muted-foreground">
                      支持视频和图片格式，最大 1GB
                    </p>
                    <input
                      ref={fileInputRef}
                      id="file-upload"
                      type="file"
                      accept="video/*,image/*"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </div>
                ) : (
                  <div className="border rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <File className="w-8 h-8 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(selectedFile.size)}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleRemoveFile}
                        disabled={uploading}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    
                    {uploading && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">上传中...</span>
                          <span className="font-medium">{uploadProgress}%</span>
                        </div>
                        <Progress value={uploadProgress} className="h-2" />
                      </div>
                    )}
                  </div>
                )}

                <p className="text-xs text-muted-foreground">
                  支持格式：MP4、WebM、MOV、AVI、MPEG、MKV、JPG、PNG、GIF、WebP
                </p>
              </div>
            </TabsContent>
          </Tabs>

          {/* 作品说明 */}
          <div className="space-y-2">
            <Label htmlFor="description">作品说明（选填）</Label>
            <Textarea
              id="description"
              placeholder="简要说明您的作品特点、创作思路等..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              最多 500 字
            </p>
          </div>

          {/* 温馨提示 */}
          <div className="bg-muted p-3 rounded-md text-sm space-y-1">
            <p className="font-medium">💡 温馨提示</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              {uploadMode === 'link' ? (
                <>
                  <li>请确保作品链接有效且可访问</li>
                  <li>提交后发布者会收到通知</li>
                  <li>在发布者审核前，您可以随时重新提交</li>
                </>
              ) : (
                <>
                  <li>文件上传后将永久保存在平台</li>
                  <li>上传大文件可能需要较长时间，请耐心等待</li>
                  <li>提交后发布者会收到通知</li>
                  <li>在发布者审核前，您可以随时重新提交</li>
                </>
              )}
            </ul>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting || uploading}
            >
              取消
            </Button>
            <Button 
              type="submit" 
              disabled={
                submitting || 
                uploading ||
                (uploadMode === 'link' && !submissionUrl.trim()) ||
                (uploadMode === 'file' && !selectedFile)
              }
            >
              {uploading ? '上传中...' : submitting ? '提交中...' : '提交作品'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
