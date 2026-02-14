import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { getPortfolios, getTask, createApplication, checkUserApplied, getUserQuotaDetails, deductUserQuotaPoints } from '@/db/api';
import { notifyTaskApply, notifyApplyFull } from '@/utils/notifications';
import type { Portfolio, Task } from '@/types/types';
import { ArrowLeft, Plus, X, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function TaskApplyPage() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [selectedPortfolios, setSelectedPortfolios] = useState<string[]>([]);
  const [portfolioLinks, setPortfolioLinks] = useState<string[]>(['']);
  const [introduction, setIntroduction] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hasApplied, setHasApplied] = useState(false);

  useEffect(() => {
    if (user && id) {
      loadData();
    }
  }, [user, id]);

  // 从 localStorage 读取选中的作品
  useEffect(() => {
    const savedSelection = localStorage.getItem('selectedPortfolios');
    if (savedSelection) {
      try {
        const ids = JSON.parse(savedSelection);
        setSelectedPortfolios(ids);
        localStorage.removeItem('selectedPortfolios'); // 读取后清除
      } catch (error) {
        console.error('读取选中作品失败:', error);
      }
    }
  }, []);

  const loadData = async () => {
    if (!user || !id) return;
    
    setLoading(true);
    try {
      const [taskData, portfoliosData, applied] = await Promise.all([
        getTask(id),
        getPortfolios(user.id),
        checkUserApplied(id, user.id),
      ]);
      setTask(taskData);
      setPortfolios(portfoliosData);
      setHasApplied(applied);
      
      if (applied) {
        toast.info('您已经申请过这个任务了');
      }
    } catch (error) {
      console.error('加载数据失败:', error);
      toast.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleGoToPortfolio = () => {
    // 保存当前选中的作品
    localStorage.setItem('selectedPortfolios', JSON.stringify(selectedPortfolios));
    // 跳转到作品集页面，传递选择模式参数
    navigate(`/portfolio?mode=select&from=/tasks/${id}/apply&max=3`);
  };

  const handleRemovePortfolio = (portfolioId: string) => {
    setSelectedPortfolios(prev => prev.filter(id => id !== portfolioId));
  };

  // 添加链接输入框
  const handleAddLinkInput = () => {
    if (portfolioLinks.length < 3) {
      setPortfolioLinks([...portfolioLinks, '']);
    }
  };

  // 删除链接输入框
  const handleRemoveLinkInput = (index: number) => {
    setPortfolioLinks(prev => prev.filter((_, i) => i !== index));
  };

  // 更新链接值
  const handleLinkChange = (index: number, value: string) => {
    const newLinks = [...portfolioLinks];
    newLinks[index] = value;
    setPortfolioLinks(newLinks);
  };

  const getSelectedPortfolioDetails = () => {
    return portfolios.filter(p => selectedPortfolios.includes(p.id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user || !id || !task || !profile) return;

    // 检查是否已经申请过
    if (hasApplied) {
      toast.error('您已经申请过这个任务了');
      return;
    }

    // 过滤有效的链接
    const validLinks = portfolioLinks.filter(link => link.trim());
    
    // 检查是否至少有一个作品（作品集或链接）
    const totalWorks = selectedPortfolios.length + validLinks.length;
    if (totalWorks === 0) {
      toast.error('请至少选择1个作品或添加1个作品链接');
      return;
    }
    if (totalWorks > 3) {
      toast.error('作品和链接总数不能超过3个');
      return;
    }

    if (introduction.length < 20) {
      toast.error('自我介绍至少20字');
      return;
    }

    // 检查额度点是否足够（新的动态额度系统）
    try {
      const quotaDetails = await getUserQuotaDetails(user.id);
      const taskCost = task.quota_points_cost || 1; // 任务消耗的额度点
      
      if (quotaDetails.available_points < taskCost) {
        toast.error(`额度点不足！此任务需要 ${taskCost} 点，您当前可用 ${quotaDetails.available_points} 点`);
        return;
      }
    } catch (error) {
      console.error('检查额度点失败:', error);
      toast.error('检查额度点失败，请稍后重试');
      return;
    }

    // 检查申请人数
    if (task.applications_count >= task.max_applications) {
      toast.error('该任务申请人数已满');
      return;
    }

    setSubmitting(true);
    try {
      // 创建申请
      await createApplication({
        task_id: id,
        creator_id: user.id,
        portfolio_ids: selectedPortfolios.length > 0 ? selectedPortfolios : undefined,
        portfolio_links: validLinks.length > 0 ? validLinks : undefined,
        introduction,
      });

      // 扣减额度点
      const taskCost = task.quota_points_cost || 1;
      const deductResult = await deductUserQuotaPoints(user.id, id, taskCost);
      
      if (!deductResult.success) {
        console.error('扣减额度点失败:', deductResult.error);
        // 虽然申请已创建，但额度点扣减失败，记录错误
        toast.warning('申请成功，但额度点扣减异常，请联系客服');
      }

      // 发送通知给发布者（失败不影响申请成功）
      try {
        console.log('[申请任务] 开始发送通知流程');
        console.log('[申请任务] 发布者ID:', task.publisher_id);
        console.log('[申请任务] 任务ID:', id);
        console.log('[申请任务] 任务标题:', task.title);
        
        const newApplicationsCount = task.applications_count + 1;
        console.log('[申请任务] 新的申请人数:', newApplicationsCount);
        
        // 发送任务申请通知
        console.log('[申请任务] 准备调用 notifyTaskApply');
        await notifyTaskApply(
          task.publisher_id,
          id,
          task.title,
          newApplicationsCount
        );
        console.log('[申请任务] notifyTaskApply 调用成功');

        // 如果申请人数达到上限，发送满额通知
        if (newApplicationsCount >= task.max_applications) {
          console.log('[申请任务] 申请人数已达上限，发送满额通知');
          await notifyApplyFull(
            task.publisher_id,
            id,
            task.title,
            task.max_applications
          );
          console.log('[申请任务] notifyApplyFull 调用成功');
        }
        
        console.log('[申请任务] 通知流程全部完成');
      } catch (notificationError) {
        console.error('[申请任务] ❌ 发送通知失败:', notificationError);
        console.error('[申请任务] ❌ 错误详情:', notificationError);
        // 通知失败不影响申请成功，只记录错误
      }

      toast.success('申请已提交');
      navigate(`/tasks/${id}`);
    } catch (error) {
      console.error('提交申请失败:', error);
      // 检查是否是重复申请错误
      if (error && typeof error === 'object' && 'code' in error && error.code === '23505') {
        toast.error('您已经申请过这个任务了');
        setHasApplied(true);
      } else {
        toast.error('提交申请失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="p-4 flex items-center justify-center min-h-[50vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </MainLayout>
    );
  }

  if (!task) {
    return (
      <MainLayout>
        <div className="p-4">
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              任务不存在
            </CardContent>
          </Card>
        </div>
      </MainLayout>
    );
  }

  const selectedPortfolioDetails = getSelectedPortfolioDetails();

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-bold">申请任务</h1>
        </div>

        {/* 任务信息 */}
        <Card>
          <CardHeader>
            <CardTitle>{task.title}</CardTitle>
            <CardDescription>预算：¥{task.budget}</CardDescription>
          </CardHeader>
        </Card>

        {/* 已申请提示 */}
        {hasApplied && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>已申请</AlertTitle>
            <AlertDescription>
              您已经申请过这个任务了，请等待发布者审核。
              <Button
                variant="link"
                className="p-0 h-auto ml-2"
                onClick={() => navigate('/my-tasks')}
              >
                查看我的申请
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* 申请表单 */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>选择代表作品</CardTitle>
              <CardDescription>从作品集中选择1-3个代表作，或添加作品链接</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* 已选择的作品 */}
              {selectedPortfolioDetails.length > 0 && (
                <div className="space-y-2">
                  {selectedPortfolioDetails.map((portfolio) => (
                    <div
                      key={portfolio.id}
                      className="flex items-center justify-between p-3 border rounded-lg bg-muted/30"
                    >
                      <div className="flex-1">
                        <p className="font-medium">{portfolio.title}</p>
                        {portfolio.description && (
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {portfolio.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemovePortfolio(portfolio.id)}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {/* 选择作品按钮 */}
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoToPortfolio}
                disabled={selectedPortfolios.length + portfolioLinks.filter(l => l.trim()).length >= 3}
              >
                <Plus className="w-4 h-4 mr-2" />
                {selectedPortfolios.length === 0
                  ? '从作品集选择'
                  : `已选 ${selectedPortfolios.length} 个作品`}
              </Button>

              {portfolios.length === 0 && (
                <div className="text-center py-4 text-muted-foreground">
                  <p className="mb-2">您还没有作品</p>
                  <Button
                    type="button"
                    variant="link"
                    onClick={() => navigate('/portfolio')}
                  >
                    去添加作品
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 作品链接 */}
          <Card>
            <CardHeader>
              <CardTitle>或添加作品链接</CardTitle>
              <CardDescription>
                <div className="space-y-1">
                  <p>适用于抖音、B站等平台的大文件作品</p>
                  <p className="text-xs text-amber-600">💡 提示：大文件作品建议使用链接方式，避免上传限制</p>
                </div>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {portfolioLinks.map((link, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    placeholder="粘贴作品链接，如：https://v.douyin.com/xxx"
                    value={link}
                    onChange={(e) => handleLinkChange(index, e.target.value)}
                    disabled={selectedPortfolios.length + portfolioLinks.filter(l => l.trim()).length >= 3 && !link.trim()}
                  />
                  {portfolioLinks.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveLinkInput(index)}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              ))}

              {portfolioLinks.length < 3 && selectedPortfolios.length + portfolioLinks.filter(l => l.trim()).length < 3 && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleAddLinkInput}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  添加更多链接
                </Button>
              )}

              <div className="text-xs text-muted-foreground">
                作品和链接总数不超过3个
              </div>
            </CardContent>
          </Card>

          {/* 自我介绍 */}
          <Card>
            <CardHeader>
              <CardTitle>自我介绍</CardTitle>
              <CardDescription>至少20字，介绍您的优势和经验</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={introduction}
                onChange={(e) => setIntroduction(e.target.value)}
                placeholder="请介绍您的视频制作经验、擅长的风格、以及为什么适合这个任务..."
                rows={6}
                className="resize-none"
              />
              <div className="mt-2 text-sm text-muted-foreground text-right">
                {introduction.length}/20
              </div>
            </CardContent>
          </Card>

          {/* 提交按钮 */}
          <Button
            type="submit"
            className="w-full"
            disabled={hasApplied || submitting || selectedPortfolios.length === 0 || introduction.length < 20}
          >
            {hasApplied ? '已申请' : submitting ? '提交中...' : '提交申请'}
          </Button>
        </form>
      </div>
    </MainLayout>
  );
}
