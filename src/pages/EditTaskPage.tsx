import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { getTask, updateTask, uploadVideo } from '@/db/api';
import { toast } from 'sonner';
import { ArrowLeft, Upload, X, Plus } from 'lucide-react';
import { Progress } from '@/components/ui/progress';

export default function EditTaskPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    budget: '',
    deadline: '',
    reference_links: [''],
  });
  
  const [referenceVideos, setReferenceVideos] = useState<File[]>([]);
  const [existingVideoUrls, setExistingVideoUrls] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [expectedCompletionHours, setExpectedCompletionHours] = useState<number | null>(null);
  const [customHours, setCustomHours] = useState('');

  // 常用标签推荐
  const suggestedTags = ['短视频', '企业宣传片', '生活VLOG', '口播视频', '产品介绍', '教程视频', '剪辑混剪', '动画制作'];

  // 约定完成时间选项
  const completionTimeOptions = [
    { label: '24小时', hours: 24 },
    { label: '48小时', hours: 48 },
    { label: '1周', hours: 168 },
    { label: '2周', hours: 336 },
  ];

  useEffect(() => {
    if (id) {
      loadTask();
    }
  }, [id]);

  const loadTask = async () => {
    if (!id) return;

    try {
      setLoading(true);
      const task = await getTask(id);
      
      if (!task) {
        toast.error('任务不存在');
        navigate('/tasks');
        return;
      }

      // 权限检查：只有发布者可以编辑
      if (task.publisher_id !== user?.id) {
        toast.error('您无权编辑此任务');
        navigate(`/tasks/${id}`);
        return;
      }

      // 状态检查：只有published状态且无申请者才能编辑
      if (task.status !== 'published' || task.applications_count > 0) {
        toast.error('该任务当前无法编辑');
        navigate(`/tasks/${id}`);
        return;
      }

      // 填充表单数据
      setFormData({
        title: task.title,
        description: task.description,
        budget: task.budget.toString(),
        deadline: new Date(task.deadline).toISOString().slice(0, 16),
        reference_links: task.reference_links && task.reference_links.length > 0 
          ? task.reference_links 
          : [''],
      });

      if (task.tags) {
        setTags(task.tags);
      }

      if (task.reference_videos) {
        setExistingVideoUrls(task.reference_videos);
      }

      if (task.expected_completion_hours) {
        setExpectedCompletionHours(task.expected_completion_hours);
        // 如果不是预设选项，设置为自定义
        if (!completionTimeOptions.some(opt => opt.hours === task.expected_completion_hours)) {
          setCustomHours(task.expected_completion_hours.toString());
        }
      }
    } catch (error) {
      console.error('加载任务失败:', error);
      toast.error('加载任务失败');
      navigate('/tasks');
    } finally {
      setLoading(false);
    }
  };

  // 添加标签
  const handleAddTag = () => {
    const trimmedTag = tagInput.trim();
    if (!trimmedTag) {
      toast.error('请输入标签内容');
      return;
    }
    if (tags.length >= 5) {
      toast.error('最多只能添加5个标签');
      return;
    }
    if (tags.includes(trimmedTag)) {
      toast.error('标签已存在');
      return;
    }
    setTags([...tags, trimmedTag]);
    setTagInput('');
  };

  // 删除标签
  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  // 快速添加推荐标签
  const handleAddSuggestedTag = (tag: string) => {
    if (tags.length >= 5) {
      toast.error('最多只能添加5个标签');
      return;
    }
    if (tags.includes(tag)) {
      toast.error('标签已存在');
      return;
    }
    setTags([...tags, tag]);
  };

  // 删除已有视频
  const handleRemoveExistingVideo = (index: number) => {
    setExistingVideoUrls(existingVideoUrls.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !id) return;

    if (!formData.title || !formData.description || !formData.budget || !formData.deadline) {
      toast.error('请填写所有必填项');
      return;
    }

    // 验证约定完成时间必填
    if (!expectedCompletionHours || expectedCompletionHours <= 0) {
      toast.error('请选择约定完成时间');
      return;
    }

    const budget = parseFloat(formData.budget);
    if (isNaN(budget) || budget <= 0) {
      toast.error('请输入有效的预算金额');
      return;
    }

    const deadline = new Date(formData.deadline);
    if (deadline <= new Date()) {
      toast.error('截止时间必须晚于当前时间');
      return;
    }

    try {
      setSubmitting(true);

      // 上传新的参考视频
      let newVideoUrls: string[] = [];
      if (referenceVideos.length > 0) {
        setUploadProgress(10);
        for (let i = 0; i < referenceVideos.length; i++) {
          const file = referenceVideos[i];
          const url = await uploadVideo(file, 'reference');
          newVideoUrls.push(url);
          setUploadProgress(10 + ((i + 1) / referenceVideos.length) * 40);
        }
      }

      // 合并已有视频和新上传的视频
      const allVideoUrls = [...existingVideoUrls, ...newVideoUrls];

      setUploadProgress(60);

      // 更新任务
      await updateTask(id, {
        title: formData.title,
        description: formData.description,
        budget: budget,
        deadline: deadline.toISOString(),
        expected_completion_hours: expectedCompletionHours!, // 必填，使用非空断言
        reference_links: formData.reference_links.filter(link => link.trim() !== ''),
        reference_videos: allVideoUrls.length > 0 ? allVideoUrls : undefined,
        tags: tags.length > 0 ? tags : undefined,
      });

      setUploadProgress(100);
      toast.success('任务更新成功');
      navigate(`/tasks/${id}`);
    } catch (error) {
      console.error('更新任务失败:', error);
      toast.error('更新任务失败');
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="p-4 space-y-4">
          <Skeleton className="h-10 w-full bg-muted" />
          <Skeleton className="h-64 w-full bg-muted" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-xl font-bold">编辑任务</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>基本信息</CardTitle>
              <CardDescription>修改任务的基本信息</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 任务标题 */}
              <div className="space-y-2">
                <Label htmlFor="title">任务标题 *</Label>
                <Input
                  id="title"
                  placeholder="例如：制作一个3分钟的企业宣传片"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                />
              </div>

              {/* 任务描述 */}
              <div className="space-y-2">
                <Label htmlFor="description">任务描述 *</Label>
                <Textarea
                  id="description"
                  placeholder="详细描述您的需求，包括视频风格、时长、内容要求等"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={5}
                  required
                />
              </div>

              {/* 预算和截止时间 */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="budget">预算（元）*</Label>
                  <Input
                    id="budget"
                    type="number"
                    placeholder="1000"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    min="0"
                    step="0.01"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="deadline">截止时间 *</Label>
                  <Input
                    id="deadline"
                    type="datetime-local"
                    value={formData.deadline}
                    onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                    required
                  />
                </div>
              </div>

              {/* 约定完成时间 */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>约定完成时间 <span className="text-destructive">*</span></Label>
                  <p className="text-xs text-muted-foreground">
                    从任务匹配成功开始，创作者帮您完成视频任务所需的预期时间
                  </p>
                </div>

                {/* 快捷选项 */}
                <div className="flex flex-wrap gap-2">
                  {completionTimeOptions.map((option) => (
                    <Badge
                      key={option.hours}
                      variant={expectedCompletionHours === option.hours ? 'default' : 'outline'}
                      className="cursor-pointer hover:bg-secondary px-3 py-1.5"
                      onClick={() => {
                        setExpectedCompletionHours(option.hours);
                        setCustomHours('');
                      }}
                    >
                      {option.label}
                    </Badge>
                  ))}
                  <Badge
                    variant={expectedCompletionHours !== null && !completionTimeOptions.some(opt => opt.hours === expectedCompletionHours) ? 'default' : 'outline'}
                    className="cursor-pointer hover:bg-secondary px-3 py-1.5"
                    onClick={() => {
                      setExpectedCompletionHours(null);
                      setCustomHours('');
                    }}
                  >
                    自定义
                  </Badge>
                </div>

                {/* 自定义输入 */}
                {(expectedCompletionHours === null || !completionTimeOptions.some(opt => opt.hours === expectedCompletionHours)) && (
                  <div className="flex gap-2 items-end">
                    <div className="flex-1 space-y-2">
                      <Input
                        type="number"
                        placeholder="输入小时数"
                        value={customHours}
                        onChange={(e) => {
                          setCustomHours(e.target.value);
                          const hours = parseInt(e.target.value);
                          if (!isNaN(hours) && hours > 0) {
                            setExpectedCompletionHours(hours);
                          }
                        }}
                        min="1"
                      />
                    </div>
                    <span className="text-sm text-muted-foreground pb-2">小时</span>
                  </div>
                )}

                {/* 当前选择显示 */}
                {expectedCompletionHours && (
                  <div className="text-sm text-muted-foreground">
                    已选择：{expectedCompletionHours}小时
                    {expectedCompletionHours >= 24 && ` (约${Math.floor(expectedCompletionHours / 24)}天)`}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 任务标签 */}
          <Card>
            <CardHeader>
              <CardTitle>任务标签</CardTitle>
              <CardDescription>添加标签帮助创作者更好地找到您的任务（最多5个）</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 已添加的标签 */}
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="gap-1">
                      {tag}
                      <X
                        className="w-3 h-3 cursor-pointer"
                        onClick={() => handleRemoveTag(tag)}
                      />
                    </Badge>
                  ))}
                </div>
              )}

              {/* 添加标签 */}
              <div className="flex gap-2">
                <Input
                  placeholder="输入自定义标签"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  disabled={tags.length >= 5}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddTag}
                  disabled={tags.length >= 5}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              {/* 推荐标签 */}
              <div className="space-y-2">
                <Label>推荐标签</Label>
                <div className="flex flex-wrap gap-2">
                  {suggestedTags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                      onClick={() => handleAddSuggestedTag(tag)}
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 参考资料 */}
          <Card>
            <CardHeader>
              <CardTitle>参考资料（可选）</CardTitle>
              <CardDescription>上传参考视频或提供参考链接</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 已有参考视频 */}
              {existingVideoUrls.length > 0 && (
                <div className="space-y-2">
                  <Label>已有参考视频</Label>
                  <div className="space-y-2">
                    {existingVideoUrls.map((url, index) => (
                      <div key={index} className="flex items-center gap-2 p-2 border rounded">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 text-sm text-primary hover:underline truncate"
                        >
                          视频 {index + 1}
                        </a>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveExistingVideo(index)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 上传新视频 */}
              <div className="space-y-2">
                <Label htmlFor="videos">上传新的参考视频</Label>
                <div className="border-2 border-dashed rounded-lg p-6 text-center">
                  <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <Input
                    id="videos"
                    type="file"
                    accept="video/*"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      setReferenceVideos(files);
                    }}
                    className="hidden"
                  />
                  <label htmlFor="videos" className="cursor-pointer">
                    <p className="text-sm text-muted-foreground mb-1">
                      点击上传或拖拽视频文件
                    </p>
                    <p className="text-xs text-muted-foreground">
                      支持 MP4、MOV 等格式
                    </p>
                  </label>
                  {referenceVideos.length > 0 && (
                    <div className="mt-3 text-sm text-primary">
                      已选择 {referenceVideos.length} 个文件
                    </div>
                  )}
                </div>
              </div>

              {/* 参考链接 */}
              <div className="space-y-2">
                <Label>参考链接</Label>
                {formData.reference_links.map((link, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      placeholder="https://example.com/video"
                      value={link}
                      onChange={(e) => {
                        const newLinks = [...formData.reference_links];
                        newLinks[index] = e.target.value;
                        setFormData({ ...formData, reference_links: newLinks });
                      }}
                    />
                    {formData.reference_links.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          const newLinks = formData.reference_links.filter((_, i) => i !== index);
                          setFormData({ ...formData, reference_links: newLinks });
                        }}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFormData({
                      ...formData,
                      reference_links: [...formData.reference_links, ''],
                    });
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  添加链接
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 上传进度 */}
          {uploadProgress > 0 && (
            <Card>
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>更新进度</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* 提交按钮 */}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => navigate(-1)}
              disabled={submitting}
            >
              取消
            </Button>
            <Button type="submit" className="flex-1" disabled={submitting}>
              {submitting ? '更新中...' : '保存修改'}
            </Button>
          </div>
        </form>
      </div>
    </MainLayout>
  );
}
