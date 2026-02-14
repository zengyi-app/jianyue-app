/**
 * 任务仲裁申请对话框
 */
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, Upload, X, FileImage, FileVideo, Loader2, Link as LinkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { createTaskDispute, getDisputeTypeText, type DisputeType, type DisputeStage } from '@/db/dispute';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/db/supabase';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface DisputeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
  userId: string;
  taskTitle: string;
  disputeStage: DisputeStage;
  userRole: 'publisher' | 'creator'; // 新增：用户角色
  onSuccess?: () => void;
}

interface UploadedFile {
  name: string;
  url: string;
  type: 'image' | 'video';
  size: number;
}

export default function DisputeDialog({
  open,
  onOpenChange,
  taskId,
  userId,
  taskTitle,
  disputeStage,
  userRole, // 新增：用户角色
  onSuccess,
}: DisputeDialogProps) {
  // 根据用户角色设置默认争议类型
  const defaultDisputeType = userRole === 'publisher' ? 'quality_issue' : 'publisher_unresponsive';
  const [disputeType, setDisputeType] = useState<DisputeType>(defaultDisputeType);
  const [claim, setClaim] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [newEvidenceUrl, setNewEvidenceUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 发布者视角的争议类型
  const publisherDisputeTypes: { value: DisputeType; label: string; description: string }[] = [
    { value: 'quality_issue', label: '质量问题', description: '作品质量不符合要求或存在明显瑕疵' },
    { value: 'delivery_delay', label: '交付延迟', description: '未按约定时间完成或提交作品' },
    { value: 'requirement_mismatch', label: '需求不符', description: '作品内容与需求描述不一致' },
    { value: 'communication_issue', label: '沟通问题', description: '沟通困难、态度恶劣或不回应' },
    { value: 'other', label: '其他问题', description: '其他类型的争议' },
  ];

  // 创作者视角的争议类型
  const creatorDisputeTypes: { value: DisputeType; label: string; description: string }[] = [
    { value: 'publisher_unresponsive', label: '对方失联，任务无法推进', description: '发布者长期不回复、不提供必要信息导致工作卡住' },
    { value: 'frequent_requirement_changes', label: '对方频繁变更或增加需求', description: '超出原定范围、工作量显著增加且未协商补偿' },
    { value: 'unreasonable_rejection', label: '对方无合理理由拒绝验收', description: '主观否定合格作品、以差评要挟、拒不确认完成' },
    { value: 'extra_work_demand', label: '对方要求合同外的免费工作', description: '在验收时要求未约定的免费修改、额外服务' },
    { value: 'publisher_violation', label: '对方存在违规行为', description: '引导线下交易、提供违规素材、进行人身威胁等' },
  ];

  // 根据用户角色选择争议类型列表
  const disputeTypes = userRole === 'publisher' ? publisherDisputeTypes : creatorDisputeTypes;

  // 处理文件上传
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);

    try {
      for (const file of Array.from(files)) {
        // 验证文件类型
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        
        if (!isImage && !isVideo) {
          toast.error(`文件 ${file.name} 格式不支持，仅支持图片和视频`);
          continue;
        }

        // 验证文件大小
        const maxSize = isImage ? 5 * 1024 * 1024 : 50 * 1024 * 1024; // 图片5MB，视频50MB
        if (file.size > maxSize) {
          toast.error(`文件 ${file.name} 超过大小限制（${isImage ? '5MB' : '50MB'}）`);
          continue;
        }

        // 生成文件名
        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
        const filePath = `dispute_evidence/${fileName}`;

        // 上传到 Supabase Storage
        const { data, error } = await supabase.storage
          .from('app-8htwje2398u9_dispute_evidence')
          .upload(filePath, file, {
            cacheControl: '3600',
            upsert: false,
          });

        if (error) {
          console.error('上传失败:', error);
          toast.error(`上传 ${file.name} 失败：${error.message}`);
          continue;
        }

        // 获取公开URL
        const { data: urlData } = supabase.storage
          .from('app-8htwje2398u9_dispute_evidence')
          .getPublicUrl(data.path);

        // 添加到已上传文件列表
        setUploadedFiles(prev => [
          ...prev,
          {
            name: file.name,
            url: urlData.publicUrl,
            type: isImage ? 'image' : 'video',
            size: file.size,
          },
        ]);

        toast.success(`${file.name} 上传成功`);
      }
    } catch (error) {
      console.error('上传错误:', error);
      toast.error('上传失败，请重试');
    } finally {
      setUploading(false);
      // 清空 input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // 删除已上传的文件
  const handleRemoveUploadedFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  // 添加链接证据
  const handleAddEvidence = () => {
    if (!newEvidenceUrl.trim()) {
      toast.error('请输入证据链接');
      return;
    }

    // 简单的URL验证
    try {
      new URL(newEvidenceUrl);
      setEvidenceUrls([...evidenceUrls, newEvidenceUrl]);
      setNewEvidenceUrl('');
    } catch {
      toast.error('请输入有效的URL');
    }
  };

  // 删除链接证据
  const handleRemoveEvidence = (index: number) => {
    setEvidenceUrls(evidenceUrls.filter((_, i) => i !== index));
  };

  // 格式化文件大小
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleSubmit = async () => {
    // 验证
    if (!disputeType) {
      toast.error('请选择争议类型');
      return;
    }

    if (!claim.trim()) {
      toast.error('请描述您的诉求');
      return;
    }

    if (claim.trim().length < 20) {
      toast.error('诉求描述至少需要20个字');
      return;
    }

    try {
      setSubmitting(true);

      // 合并所有证据URL（上传的文件 + 手动输入的链接）
      const allEvidenceUrls = [
        ...uploadedFiles.map(file => file.url),
        ...evidenceUrls,
      ];

      const disputeId = await createTaskDispute({
        taskId,
        userId,
        disputeType,
        disputeStage,
        claim: claim.trim(),
        evidenceUrls: allEvidenceUrls.length > 0 ? allEvidenceUrls : undefined,
      });

      toast.success('仲裁申请已提交，平台将尽快处理');
      
      // 重置表单（根据用户角色设置默认值）
      setDisputeType(defaultDisputeType);
      setClaim('');
      setEvidenceUrls([]);
      setUploadedFiles([]);
      setNewEvidenceUrl('');
      
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      console.error('提交仲裁申请失败:', error);
      toast.error(error instanceof Error ? error.message : '提交失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>申请任务仲裁</DialogTitle>
          <DialogDescription>
            任务：{taskTitle}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* 提示信息 */}
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              申请仲裁后，平台将介入处理此任务的争议。请如实描述问题并提供相关证据，以便平台做出公正的裁决。
            </AlertDescription>
          </Alert>

          {/* 争议类型 */}
          <div className="space-y-2">
            <Label htmlFor="dispute-type">争议类型 *</Label>
            <Select value={disputeType} onValueChange={(value) => setDisputeType(value as DisputeType)}>
              <SelectTrigger id="dispute-type">
                <SelectValue placeholder="请选择争议类型" />
              </SelectTrigger>
              <SelectContent>
                {disputeTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    <div className="flex flex-col items-start">
                      <span className="font-medium">{type.label}</span>
                      <span className="text-xs text-muted-foreground">{type.description}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 诉求描述 */}
          <div className="space-y-2">
            <Label htmlFor="claim">诉求描述 *</Label>
            <Textarea
              id="claim"
              placeholder="请详细描述您遇到的问题和诉求（至少20字）&#10;&#10;建议包含：&#10;1. 问题发生的时间和具体情况&#10;2. 您的诉求和期望的解决方案&#10;3. 相关的沟通记录或约定"
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              rows={8}
              className="resize-none"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>至少20个字</span>
              <span>{claim.length} / 500</span>
            </div>
          </div>

          {/* 证据材料 */}
          <div className="space-y-2">
            <Label>证据材料（可选）</Label>
            <p className="text-sm text-muted-foreground">
              支持上传图片/视频或提供证据链接，有助于平台更快做出裁决
            </p>
            
            <Tabs defaultValue="upload" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="upload">
                  <Upload className="w-4 h-4 mr-2" />
                  本地上传
                </TabsTrigger>
                <TabsTrigger value="link">
                  <LinkIcon className="w-4 h-4 mr-2" />
                  添加链接
                </TabsTrigger>
              </TabsList>

              {/* 本地上传 */}
              <TabsContent value="upload" className="space-y-3">
                {/* 上传按钮 */}
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="w-full"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        上传中...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 mr-2" />
                        选择文件上传
                      </>
                    )}
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground">
                  支持图片（JPG、PNG、GIF、WebP，最大5MB）和视频（MP4、WebM、MOV，最大50MB）
                </p>

                {/* 已上传的文件列表 */}
                {uploadedFiles.length > 0 && (
                  <div className="space-y-2">
                    {uploadedFiles.map((file, index) => (
                      <div key={index} className="flex items-center gap-3 p-3 bg-muted rounded-md">
                        {file.type === 'image' ? (
                          <FileImage className="w-5 h-5 text-blue-500 flex-shrink-0" />
                        ) : (
                          <FileVideo className="w-5 h-5 text-purple-500 flex-shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{file.name}</p>
                          <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveUploadedFile(index)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* 添加链接 */}
              <TabsContent value="link" className="space-y-3">
                {/* 添加链接输入 */}
                <div className="flex gap-2">
                  <Input
                    type="url"
                    placeholder="输入证据链接（图片、视频等）"
                    value={newEvidenceUrl}
                    onChange={(e) => setNewEvidenceUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddEvidence();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={handleAddEvidence}>
                    添加
                  </Button>
                </div>

                {/* 已添加的链接列表 */}
                {evidenceUrls.length > 0 && (
                  <div className="space-y-2">
                    {evidenceUrls.map((url, index) => (
                      <div key={index} className="flex items-center gap-2 p-2 bg-muted rounded-md">
                        <LinkIcon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <span className="flex-1 text-sm truncate">{url}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveEvidence(index)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>

            {/* 显示总数 */}
            {(uploadedFiles.length > 0 || evidenceUrls.length > 0) && (
              <p className="text-xs text-muted-foreground">
                已添加 {uploadedFiles.length + evidenceUrls.length} 个证据材料
              </p>
            )}
          </div>

          {/* 温馨提示 */}
          <div className="p-4 bg-muted/50 rounded-lg space-y-2">
            <h4 className="font-medium text-sm">温馨提示</h4>
            <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
              <li>仲裁申请提交后，任务将暂停进行，等待平台处理</li>
              <li>平台将在1-3个工作日内完成调查和裁决</li>
              <li>请保持联系方式畅通，配合平台调查</li>
              <li>恶意申请仲裁将影响您的信用评分</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? '提交中...' : '提交仲裁申请'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
