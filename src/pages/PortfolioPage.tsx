import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getPortfolios, createPortfolio, deletePortfolio, uploadVideo, uploadImage } from '@/db/api';
import type { Portfolio } from '@/types/types';
import { Plus, Trash2, Upload, ExternalLink, ArrowLeft, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Progress } from '@/components/ui/progress';

export default function PortfolioPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // 选择模式相关
  const isSelectMode = searchParams.get('mode') === 'select';
  const returnPath = searchParams.get('from') || '/profile';
  const maxSelection = parseInt(searchParams.get('max') || '3');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    external_link: '',
  });
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  useEffect(() => {
    if (user) {
      loadPortfolios();
    }
  }, [user]);

  // 加载已选中的作品
  useEffect(() => {
    if (isSelectMode) {
      const saved = localStorage.getItem('selectedPortfolios');
      if (saved) {
        try {
          const ids = JSON.parse(saved);
          setSelectedIds(ids);
        } catch (error) {
          console.error('读取选中作品失败:', error);
        }
      }
    }
  }, [isSelectMode]);

  const loadPortfolios = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      const data = await getPortfolios(user.id);
      setPortfolios(data);
    } catch (error) {
      console.error('加载作品集失败:', error);
      toast.error('加载作品集失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) return;

    if (!formData.title) {
      toast.error('请输入作品标题');
      return;
    }

    if (!videoFile && !formData.external_link) {
      toast.error('请上传视频或添加外部链接');
      return;
    }

    if (portfolios.length >= 20) {
      toast.error('作品集最多20个');
      return;
    }

    setUploading(true);
    try {
      let videoUrl = '';
      let thumbnailUrl = '';

      // 上传视频
      if (videoFile) {
        setUploadProgress(30);
        videoUrl = await uploadVideo(videoFile, user.id);
      }

      // 上传缩略图
      if (thumbnailFile) {
        setUploadProgress(60);
        thumbnailUrl = await uploadImage(thumbnailFile, user.id);
      }

      setUploadProgress(90);

      // 创建作品
      await createPortfolio({
        user_id: user.id,
        title: formData.title,
        description: formData.description || undefined,
        video_url: videoUrl || undefined,
        external_link: formData.external_link || undefined,
        thumbnail_url: thumbnailUrl || undefined,
        // 开发阶段：不设置is_approved，使用数据库默认值true
      });

      toast.success('作品添加成功');
      setDialogOpen(false);
      resetForm();
      loadPortfolios();
    } catch (error) {
      console.error('添加作品失败:', error);
      toast.error('添加作品失败');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleToggleSelect = (portfolioId: string) => {
    if (selectedIds.includes(portfolioId)) {
      setSelectedIds(prev => prev.filter(id => id !== portfolioId));
    } else {
      if (selectedIds.length >= maxSelection) {
        toast.error(`最多选择${maxSelection}个作品`);
        return;
      }
      setSelectedIds(prev => [...prev, portfolioId]);
    }
  };

  const handleConfirmSelection = () => {
    // 保存选中的作品到 localStorage
    localStorage.setItem('selectedPortfolios', JSON.stringify(selectedIds));
    // 返回到原页面
    navigate(returnPath);
  };

  const handleDelete = async (portfolioId: string) => {
    if (!confirm('确定要删除这个作品吗？')) return;

    try {
      await deletePortfolio(portfolioId);
      toast.success('作品已删除');
      loadPortfolios();
    } catch (error) {
      console.error('删除作品失败:', error);
      toast.error('删除作品失败');
    }
  };

  const resetForm = () => {
    setFormData({ title: '', description: '', external_link: '' });
    setVideoFile(null);
    setThumbnailFile(null);
  };

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => navigate(isSelectMode ? returnPath : -1 as never)}
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">
                {isSelectMode ? '选择作品' : '作品集管理'}
              </h1>
              {isSelectMode ? (
                <p className="text-sm text-muted-foreground">
                  已选 {selectedIds.length}/{maxSelection}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">{portfolios.length}/20</p>
              )}
            </div>
          </div>
          {isSelectMode ? (
            <Button 
              onClick={handleConfirmSelection}
              disabled={selectedIds.length === 0}
            >
              <Check className="w-4 h-4 mr-2" />
              确认选择
            </Button>
          ) : (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button disabled={portfolios.length >= 20}>
                  <Plus className="w-4 h-4 mr-2" />
                  添加作品
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>添加作品</DialogTitle>
                <DialogDescription>上传视频或添加外部链接</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="title">作品标题 *</Label>
                  <Input
                    id="title"
                    placeholder="例如：产品宣传片"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">作品描述</Label>
                  <Textarea
                    id="description"
                    placeholder="简单介绍这个作品"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label>上传视频</Label>
                  <div>
                    <Input
                      type="file"
                      accept="video/*"
                      onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                      className="hidden"
                      id="video-upload"
                    />
                    <Label
                      htmlFor="video-upload"
                      className="flex items-center justify-center gap-2 p-4 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <Upload className="w-5 h-5" />
                      <span>{videoFile ? videoFile.name : '点击上传视频'}</span>
                    </Label>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>上传缩略图</Label>
                  <div>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setThumbnailFile(e.target.files?.[0] || null)}
                      className="hidden"
                      id="thumbnail-upload"
                    />
                    <Label
                      htmlFor="thumbnail-upload"
                      className="flex items-center justify-center gap-2 p-4 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <Upload className="w-5 h-5" />
                      <span>{thumbnailFile ? thumbnailFile.name : '点击上传缩略图'}</span>
                    </Label>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="external_link">或添加外部链接</Label>
                  <Input
                    id="external_link"
                    type="url"
                    placeholder="https://..."
                    value={formData.external_link}
                    onChange={(e) => setFormData({ ...formData, external_link: e.target.value })}
                  />
                </div>

                {uploadProgress > 0 && uploadProgress < 100 && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>上传中...</span>
                      <span>{Math.round(uploadProgress)}%</span>
                    </div>
                    <Progress value={uploadProgress} />
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={uploading}>
                  {uploading ? '上传中...' : '添加'}
                </Button>
              </form>
            </DialogContent>
            </Dialog>
          )}
        </div>

        {/* 作品列表 */}
        <div className="grid grid-cols-1 gap-3">
          {loading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
              </CardContent>
            </Card>
          ) : portfolios.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                暂无作品，点击右上角添加
              </CardContent>
            </Card>
          ) : (
            portfolios.map((portfolio) => (
              <Card 
                key={portfolio.id}
                className={isSelectMode && selectedIds.includes(portfolio.id) ? 'border-primary bg-primary/5' : ''}
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    {isSelectMode && (
                      <Checkbox
                        checked={selectedIds.includes(portfolio.id)}
                        onCheckedChange={() => handleToggleSelect(portfolio.id)}
                        className="mt-1"
                      />
                    )}
                    <div 
                      className="flex-1 cursor-pointer"
                      onClick={() => isSelectMode && handleToggleSelect(portfolio.id)}
                    >
                      <CardTitle className="text-lg">{portfolio.title}</CardTitle>
                      {portfolio.description && (
                        <CardDescription className="mt-2">{portfolio.description}</CardDescription>
                      )}
                    </div>
                    {!isSelectMode && (
                      <div className="flex gap-2 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(portfolio.id)}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2"
                  onClick={() => isSelectMode && handleToggleSelect(portfolio.id)}
                >
                  {portfolio.video_url && (
                    <a
                      href={portfolio.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-primary hover:underline"
                      onClick={(e) => isSelectMode && e.preventDefault()}
                    >
                      <ExternalLink className="w-4 h-4" />
                      查看视频
                    </a>
                  )}
                  {portfolio.external_link && (
                    <a
                      href={portfolio.external_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-primary hover:underline"
                    >
                      <ExternalLink className="w-4 h-4" />
                      外部链接
                    </a>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </MainLayout>
  );
}
