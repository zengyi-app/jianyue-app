import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { 
  notifyTaskApply, 
  notifyWorkSubmitted,
  notifyMatchSuccess 
} from '@/utils/notifications';

/**
 * 通知系统测试页面
 * 用于测试各种通知是否能正常发送
 */
export default function TestNotificationPage() {
  const { user } = useAuth();
  const [publisherId, setPublisherId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [taskTitle, setTaskTitle] = useState('测试任务');
  const [loading, setLoading] = useState(false);

  const testTaskApplyNotification = async () => {
    if (!publisherId || !taskId) {
      toast.error('请填写发布者ID和任务ID');
      return;
    }

    setLoading(true);
    try {
      console.log('========== 开始测试申请任务通知 ==========');
      console.log('发布者ID:', publisherId);
      console.log('任务ID:', taskId);
      console.log('任务标题:', taskTitle);
      
      await notifyTaskApply(publisherId, taskId, taskTitle, 1);
      
      console.log('========== 申请任务通知发送成功 ==========');
      toast.success('申请任务通知发送成功！请检查通知中心');
    } catch (error) {
      console.error('========== 申请任务通知发送失败 ==========');
      console.error('错误:', error);
      toast.error('发送失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const testWorkSubmittedNotification = async () => {
    if (!publisherId || !taskId) {
      toast.error('请填写发布者ID和任务ID');
      return;
    }

    setLoading(true);
    try {
      console.log('========== 开始测试提交作品通知 ==========');
      console.log('发布者ID:', publisherId);
      console.log('任务ID:', taskId);
      console.log('任务标题:', taskTitle);
      
      await notifyWorkSubmitted(publisherId, taskId, taskTitle, '测试创作者');
      
      console.log('========== 提交作品通知发送成功 ==========');
      toast.success('提交作品通知发送成功！请检查通知中心');
    } catch (error) {
      console.error('========== 提交作品通知发送失败 ==========');
      console.error('错误:', error);
      toast.error('发送失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const testMatchSuccessNotification = async () => {
    if (!publisherId || !taskId) {
      toast.error('请填写发布者ID和任务ID');
      return;
    }

    setLoading(true);
    try {
      console.log('========== 开始测试匹配成功通知 ==========');
      console.log('发布者ID:', publisherId);
      console.log('任务ID:', taskId);
      console.log('任务标题:', taskTitle);
      
      await notifyMatchSuccess(publisherId, taskId, taskTitle, '测试创作者');
      
      console.log('========== 匹配成功通知发送成功 ==========');
      toast.success('匹配成功通知发送成功！请检查通知中心');
    } catch (error) {
      console.error('========== 匹配成功通知发送失败 ==========');
      console.error('错误:', error);
      toast.error('发送失败：' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container max-w-4xl mx-auto py-8 px-4">
      <Card>
        <CardHeader>
          <CardTitle>通知系统测试</CardTitle>
          <CardDescription>
            测试各种通知是否能正常发送到通知中心
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* 当前用户信息 */}
          <div className="p-4 bg-muted rounded-lg">
            <h3 className="font-semibold mb-2">当前登录用户</h3>
            <p className="text-sm text-muted-foreground">
              User ID: {user?.id || '未登录'}
            </p>
          </div>

          {/* 测试参数 */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="publisherId">发布者 ID（接收通知的用户）</Label>
              <Input
                id="publisherId"
                placeholder="例如：69114ece-5d09-45a6-8d6b-35330f36c0df"
                value={publisherId}
                onChange={(e) => setPublisherId(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                提示：使用 13800138001 的 user_id
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="taskId">任务 ID</Label>
              <Input
                id="taskId"
                placeholder="例如：3b9005a2-9da0-4814-a640-11cc3300f3ed"
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="taskTitle">任务标题</Label>
              <Input
                id="taskTitle"
                placeholder="测试任务"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
              />
            </div>
          </div>

          {/* 测试按钮 */}
          <div className="space-y-3">
            <h3 className="font-semibold">测试通知类型</h3>
            
            <Button
              onClick={testTaskApplyNotification}
              disabled={loading}
              className="w-full"
              variant="outline"
            >
              测试"申请任务"通知
            </Button>

            <Button
              onClick={testWorkSubmittedNotification}
              disabled={loading}
              className="w-full"
              variant="outline"
            >
              测试"提交作品"通知
            </Button>

            <Button
              onClick={testMatchSuccessNotification}
              disabled={loading}
              className="w-full"
              variant="outline"
            >
              测试"匹配成功"通知
            </Button>
          </div>

          {/* 说明 */}
          <div className="p-4 bg-yellow-50 dark:bg-yellow-950 rounded-lg border border-yellow-200 dark:border-yellow-800">
            <h4 className="font-semibold text-yellow-900 dark:text-yellow-100 mb-2">
              使用说明
            </h4>
            <ol className="text-sm text-yellow-800 dark:text-yellow-200 space-y-1 list-decimal list-inside">
              <li>打开浏览器开发者工具（F12）</li>
              <li>切换到 Console 标签</li>
              <li>填写发布者ID和任务ID</li>
              <li>点击测试按钮</li>
              <li>查看 Console 日志和通知中心</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
