/**
 * 任务仲裁申请按钮
 * 可在任务详情页的不同状态下显示
 * 支持申请仲裁和撤销仲裁
 */
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Scale, AlertCircle, X } from 'lucide-react';
import { toast } from 'sonner';
import DisputeDialog from './DisputeDialog';
import { canApplyDispute, cancelDisputeByUser, type DisputeStage, type CanApplyDisputeResult } from '@/db/dispute';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface DisputeButtonProps {
  taskId: string;
  userId: string;
  taskTitle: string;
  taskStatus: string;
  userRole: 'publisher' | 'creator'; // 新增：用户角色
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg';
  className?: string;
  onDisputeCreated?: () => void;
}

export default function DisputeButton({
  taskId,
  userId,
  taskTitle,
  taskStatus,
  userRole, // 新增：用户角色
  variant = 'outline',
  size = 'default',
  className = '',
  onDisputeCreated,
}: DisputeButtonProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [canApply, setCanApply] = useState<CanApplyDisputeResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // 根据任务状态映射到争议阶段
  const getDisputeStage = (status: string): DisputeStage | null => {
    const stageMap: Record<string, DisputeStage> = {
      'in_progress': 'in_progress',      // 进行中
      'submitted': 'pending_review',     // 已提交作品，等待验收
    };
    return stageMap[status] || null;
  };

  const disputeStage = getDisputeStage(taskStatus);

  // 检查是否可以申请仲裁
  useEffect(() => {
    checkCanApply();
  }, [taskId, userId, taskStatus]);

  const checkCanApply = async () => {
    try {
      if (!taskId || !userId) return;
      setChecking(true);
      const result = await canApplyDispute(taskId, userId);
      setCanApply(result);
    } catch (error) {
      console.error('检查仲裁权限失败:', error);
      // 即使检查失败，也默认允许（尝试）点击，点击时再提示真实错误，防止UI卡死
      setCanApply({ can_apply: true, reason: '点击尝试申请' });
    } finally {
      setChecking(false);
    }
  };

  const handleClick = () => {
    if (!canApply?.can_apply) {
      toast.error(canApply?.reason || '当前无法申请仲裁');
      return;
    }

    if (!disputeStage) {
      toast.error('当前任务状态不支持申请仲裁');
      return;
    }

    setDialogOpen(true);
  };

  const handleSuccess = () => {
    checkCanApply(); // 重新检查权限
    onDisputeCreated?.();
  };

  const handleCancelDispute = async () => {
    if (!canApply?.existing_dispute_id) {
      toast.error('未找到待撤销的仲裁');
      return;
    }

    try {
      setCancelling(true);
      await cancelDisputeByUser(canApply.existing_dispute_id, userId);
      toast.success('已撤销仲裁申请');
      setShowCancelDialog(false);
      checkCanApply(); // 重新检查权限
      onDisputeCreated?.(); // 刷新页面
    } catch (error: any) {
      console.error('撤销仲裁失败:', error);
      const errorMessage = error?.message || '撤销仲裁失败';
      toast.error(errorMessage);
    } finally {
      setCancelling(false);
    }
  };

  // 如果已经申请了仲裁且状态为待处理，显示撤销按钮
  if (canApply?.existing_dispute_id && !canApply.can_apply && canApply.reason?.includes('已申请仲裁')) {
    return (
      <>
        <Button
          variant="destructive"
          size={size}
          className={className}
          onClick={() => setShowCancelDialog(true)}
          disabled={checking || cancelling}
        >
          <X className="w-4 h-4 mr-2" />
          撤销仲裁
        </Button>

        <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>确认撤销仲裁申请？</AlertDialogTitle>
              <AlertDialogDescription>
                撤销后，任务将恢复正常流程。您可以随时重新申请仲裁。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction onClick={handleCancelDispute} disabled={cancelling}>
                {cancelling ? '撤销中...' : '确认撤销'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  // 如果不能申请，显示禁用状态的按钮
  if (!canApply?.can_apply) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={variant}
              size={size}
              className={className}
              disabled
            >
              <Scale className="w-4 h-4 mr-2" />
              申请仲裁
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{canApply?.reason || '当前无法申请仲裁'}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={handleClick}
        disabled={checking}
      >
        <Scale className="w-4 h-4 mr-2" />
        申请仲裁
      </Button>

      {disputeStage && (
        <DisputeDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          taskId={taskId}
          userId={userId}
          taskTitle={taskTitle}
          disputeStage={disputeStage}
          userRole={userRole}
          onSuccess={handleSuccess}
        />
      )}
    </>
  );
}
