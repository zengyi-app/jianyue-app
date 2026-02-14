import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertCircle, CheckCircle, XCircle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import type { TaskCancellationRequest } from '@/types/types';
import { cn } from '@/lib/utils';

interface CancellationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cancellationRequest: TaskCancellationRequest | null;
  currentUserId: string;
  onSubmit: (reason: string) => Promise<void>;
  onRespond: (approved: boolean, note?: string) => Promise<void>;
}

export function CancellationDialog({
  open,
  onOpenChange,
  cancellationRequest,
  currentUserId,
  onSubmit,
  onRespond,
}: CancellationDialogProps) {
  const [reason, setReason] = useState('');
  const [responderNote, setResponderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRequester = cancellationRequest?.requester_id === currentUserId;
  const isResponder = cancellationRequest?.responder_id === currentUserId;
  const isPending = cancellationRequest?.status === 'pending';

  const handleSubmit = async () => {
    if (!reason.trim()) {
      toast.error('请填写取消原因');
      return;
    }

    if (reason.trim().length < 10) {
      toast.error('取消原因至少需要10个字');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(reason);
      setReason('');
      onOpenChange(false);
      toast.success('取消申请已发送，等待对方确认');
    } catch (error) {
      console.error('发送取消申请失败:', error);
      toast.error('发送取消申请失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (approved: boolean) => {
    setSubmitting(true);
    try {
      await onRespond(approved, responderNote.trim() || undefined);
      setResponderNote('');
      onOpenChange(false);
      if (approved) {
        toast.success('已同意取消任务');
      } else {
        toast.success('已拒绝取消申请');
      }
    } catch (error) {
      console.error('响应取消申请失败:', error);
      toast.error('操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  // 如果没有取消申请，显示发起申请的界面
  if (!cancellationRequest) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-500" />
              申请取消任务
            </DialogTitle>
            <DialogDescription>
              取消任务需要双方确认。请说明取消原因，对方同意后任务将被取消。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="reason">取消原因 *</Label>
              <Textarea
                id="reason"
                placeholder="请详细说明取消任务的原因（至少10个字）"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                className="resize-none"
              />
              <p className="text-xs text-muted-foreground">
                {reason.length}/200 字
              </p>
            </div>

            <div className="bg-muted/50 rounded-lg p-3 space-y-2">
              <p className="text-sm font-medium">温馨提示：</p>
              <ul className="text-xs text-muted-foreground space-y-1">
                <li>• 取消申请发送后，对方将收到通知</li>
                <li>• 对方同意后，任务将被取消，额度将释放</li>
                <li>• 对方拒绝后，您可以申请管理员仲裁（功能开发中）</li>
                <li>• 请如实说明取消原因，便于对方理解</li>
              </ul>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              取消
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || !reason.trim() || reason.length < 10}
            >
              {submitting ? '发送中...' : '发送申请'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  // 如果有取消申请，显示申请详情
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {cancellationRequest.status === 'pending' && (
              <Clock className="w-5 h-5 text-orange-500" />
            )}
            {cancellationRequest.status === 'approved' && (
              <CheckCircle className="w-5 h-5 text-green-500" />
            )}
            {cancellationRequest.status === 'rejected' && (
              <XCircle className="w-5 h-5 text-red-500" />
            )}
            {cancellationRequest.status === 'completed' && (
              <CheckCircle className="w-5 h-5 text-green-500" />
            )}
            取消申请详情
          </DialogTitle>
          <DialogDescription>
            {cancellationRequest.status === 'pending' && '等待对方确认'}
            {cancellationRequest.status === 'approved' && '对方已同意取消'}
            {cancellationRequest.status === 'rejected' && '对方已拒绝取消'}
            {cancellationRequest.status === 'completed' && '任务已取消'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* 状态标识 */}
          <div className="flex items-center justify-center">
            <div
              className={cn(
                'px-4 py-2 rounded-full text-sm font-medium',
                cancellationRequest.status === 'pending' &&
                  'bg-orange-100 text-orange-700',
                cancellationRequest.status === 'approved' &&
                  'bg-green-100 text-green-700',
                cancellationRequest.status === 'rejected' &&
                  'bg-red-100 text-red-700',
                cancellationRequest.status === 'completed' &&
                  'bg-green-100 text-green-700'
              )}
            >
              {cancellationRequest.status === 'pending' && '⏳ 待对方确认'}
              {cancellationRequest.status === 'approved' && '✅ 已同意'}
              {cancellationRequest.status === 'rejected' && '❌ 已拒绝'}
              {cancellationRequest.status === 'completed' && '✅ 已完成'}
            </div>
          </div>

          {/* 申请信息 */}
          <div className="space-y-3">
            <div>
              <Label className="text-muted-foreground">申请人</Label>
              <p className="text-sm mt-1">
                {cancellationRequest.requester?.nickname ||
                  cancellationRequest.requester?.phone}
              </p>
            </div>

            <div>
              <Label className="text-muted-foreground">取消原因</Label>
              <p className="text-sm mt-1 bg-muted/50 rounded p-3">
                {cancellationRequest.reason}
              </p>
            </div>

            {cancellationRequest.responder_note && (
              <div>
                <Label className="text-muted-foreground">对方回复</Label>
                <p className="text-sm mt-1 bg-muted/50 rounded p-3">
                  {cancellationRequest.responder_note}
                </p>
              </div>
            )}

            <div className="text-xs text-muted-foreground">
              申请时间：
              {new Date(cancellationRequest.created_at).toLocaleString('zh-CN')}
            </div>
          </div>

          {/* 如果是响应者且状态为待处理，显示响应界面 */}
          {isResponder && isPending && (
            <div className="space-y-3 pt-4 border-t">
              <Label htmlFor="responder-note">回复说明（选填）</Label>
              <Textarea
                id="responder-note"
                placeholder="您可以添加一些说明..."
                value={responderNote}
                onChange={(e) => setResponderNote(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          )}

          {/* 如果被拒绝，显示仲裁提示 */}
          {isRequester &&
            cancellationRequest.status === 'rejected' && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                <p className="text-sm text-orange-800">
                  对方已拒绝取消申请。如果您认为有必要，可以申请管理员仲裁（功能开发中）。
                </p>
              </div>
            )}
        </div>

        <DialogFooter>
          {isResponder && isPending ? (
            <>
              <Button
                variant="outline"
                onClick={() => handleRespond(false)}
                disabled={submitting}
              >
                拒绝
              </Button>
              <Button
                onClick={() => handleRespond(true)}
                disabled={submitting}
              >
                {submitting ? '处理中...' : '同意取消'}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              关闭
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
