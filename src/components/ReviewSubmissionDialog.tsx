import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { TaskSubmission } from '@/types/types';
import { CheckCircle, XCircle, ExternalLink, FileText, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

interface ReviewSubmissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submission: TaskSubmission | null;
  onApprove: (feedback?: string) => Promise<void>;
  onReject: (feedback: string) => Promise<void>;
}

export function ReviewSubmissionDialog({
  open,
  onOpenChange,
  submission,
  onApprove,
  onReject,
}: ReviewSubmissionDialogProps) {
  const [feedback, setFeedback] = useState('');
  const [processing, setProcessing] = useState(false);

  const handleApprove = async () => {
    setProcessing(true);
    try {
      await onApprove(feedback.trim() || undefined);
      setFeedback('');
      onOpenChange(false);
    } catch (error) {
      console.error('确认作品失败:', error);
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!feedback.trim()) {
      return;
    }

    setProcessing(true);
    try {
      await onReject(feedback.trim());
      setFeedback('');
      onOpenChange(false);
    } catch (error) {
      console.error('退回作品失败:', error);
    } finally {
      setProcessing(false);
    }
  };

  if (!submission) return null;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary">待审核</Badge>;
      case 'approved':
        return <Badge className="bg-green-500">已确认</Badge>;
      case 'rejected':
        return <Badge variant="destructive">已退回</Badge>;
      default:
        return null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-[600px] max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            审核任务作品
          </DialogTitle>
          <DialogDescription>
            查看创作者提交的作品并进行审核
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto flex-1 pr-2">
          {/* 提交信息 */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-muted rounded-lg">
            <div>
              <p className="text-xs text-muted-foreground mb-1">提交版本</p>
              <p className="font-medium text-sm">第 {submission.version} 版</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">提交状态</p>
              {getStatusBadge(submission.status)}
            </div>
            <div className="col-span-2">
              <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                提交时间
              </p>
              <p className="text-xs">
                {format(new Date(submission.created_at), 'yyyy年MM月dd日 HH:mm', { locale: zhCN })}
              </p>
            </div>
          </div>

          {/* 作品链接 */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2 text-sm">
              <ExternalLink className="w-4 h-4" />
              作品链接
            </Label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 p-2 bg-muted rounded-md text-xs overflow-x-auto whitespace-nowrap scrollbar-thin">
                {submission.submission_url}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(submission.submission_url, '_blank')}
                className="flex-shrink-0"
              >
                打开链接
              </Button>
            </div>
          </div>

          {/* 作品说明 */}
          {submission.description && (
            <div className="space-y-2">
              <Label className="text-sm">作品说明</Label>
              <div className="p-3 bg-muted rounded-md text-sm whitespace-pre-wrap max-h-32 overflow-y-auto">
                {submission.description}
              </div>
            </div>
          )}

          {/* 反馈意见 */}
          <div className="space-y-2">
            <Label htmlFor="feedback" className="text-sm">
              反馈意见
              {submission.status === 'pending' && (
                <span className="text-destructive ml-1">*（退回时必填）</span>
              )}
            </Label>
            <Textarea
              id="feedback"
              placeholder={submission.status === 'pending' 
                ? "请填写反馈意见，例如：需要修改的地方、改进建议等" 
                : "暂无反馈意见"}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              rows={3}
              className="resize-none text-sm"
              disabled={submission.status !== 'pending'}
            />
            {submission.status === 'pending' && !feedback.trim() && (
              <p className="text-xs text-muted-foreground">
                💡 退回作品时必须填写反馈意见
              </p>
            )}
          </div>

          {/* 已有反馈 */}
          {submission.feedback && submission.status !== 'pending' && (
            <div className="space-y-2">
              <Label className="text-sm">历史反馈</Label>
              <div className="p-3 bg-muted rounded-md text-sm whitespace-pre-wrap max-h-32 overflow-y-auto">
                {submission.feedback}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-shrink-0 gap-2 flex-col sm:flex-row pt-4 border-t">
          {submission.status === 'pending' && !feedback.trim() && (
            <div className="w-full p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded text-xs text-amber-800 dark:text-amber-200">
              ⚠️ 请先填写反馈意见才能退回作品
            </div>
          )}
          
          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={processing}
              className="flex-1 sm:flex-none"
            >
              稍后处理
            </Button>
            
            {submission.status === 'pending' && (
              <>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleReject}
                  disabled={processing || !feedback.trim()}
                  title={!feedback.trim() ? '请先填写反馈意见' : '退回作品'}
                  className="flex-1 sm:flex-none"
                >
                  <XCircle className="w-4 h-4 mr-1" />
                  退回
                </Button>
                <Button
                  type="button"
                  onClick={handleApprove}
                  disabled={processing}
                  title="确认作品符合要求"
                  className="flex-1 sm:flex-none"
                >
                  <CheckCircle className="w-4 h-4 mr-1" />
                  确认
                </Button>
              </>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
