import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TaskStatusBadge } from '@/components/TaskStatusBadge';
import type { TaskStatusHistory } from '@/types/types';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { 
  CheckCircle, 
  Clock, 
  UserCheck, 
  XCircle, 
  FileText,
  AlertCircle,
  Shield
} from 'lucide-react';

interface TaskStatusTimelineProps {
  history: TaskStatusHistory[];
  className?: string;
}

export function TaskStatusTimeline({ history, className }: TaskStatusTimelineProps) {
  const getStatusIcon = (changeType: string, toStatus: string) => {
    switch (changeType) {
      case 'creator_selected':
        return <UserCheck className="w-5 h-5 text-primary" />;
      case 'application_rejected':
        return <XCircle className="w-5 h-5 text-destructive" />;
      case 'task_cancelled':
        return <AlertCircle className="w-5 h-5 text-destructive" />;
      default:
        switch (toStatus) {
          case 'published':
            return <FileText className="w-5 h-5 text-secondary" />;
          case 'in_progress':
            return <Clock className="w-5 h-5 text-primary" />;
          case 'submitted':
            return <FileText className="w-5 h-5 text-primary" />;
          case 'completed':
            return <CheckCircle className="w-5 h-5 text-green-500" />;
          case 'disputed':
            return <Shield className="w-5 h-5 text-indigo-600 animate-pulse" />;
          case 'arbitration_completed':
            return <CheckCircle className="w-5 h-5 text-indigo-500" />;
          case 'cancelled':
            return <XCircle className="w-5 h-5 text-destructive" />;
          default:
            return <Clock className="w-5 h-5 text-muted-foreground" />;
        }
    }
  };

  const getStatusLabel = (changeType: string, toStatus: string, metadata?: Record<string, any>) => {
    switch (changeType) {
      case 'creator_selected':
        return {
          title: '已选择创作者',
          description: metadata?.rejected_count 
            ? `其他 ${metadata.rejected_count} 位申请者已自动拒绝` 
            : '创作者已确认',
        };
      case 'application_rejected':
        return {
          title: '申请已拒绝',
          description: '发布者选择了其他创作者',
        };
      case 'task_cancelled':
        return {
          title: '任务已取消',
          description: metadata?.reason || '任务被取消',
        };
      case 'dispute_created':
        return {
          title: '申请仲裁',
          description: metadata?.reason || '任务已进入仲裁流程',
        };
      case 'dispute_cancelled':
        return {
          title: '仲裁已撤销',
          description: '仲裁申请已被用户主动撤销',
        };
      case 'arbitration_resolved':
        return {
          title: '仲裁已裁决',
          description: '平台管理员已完成争议裁决',
        };
      default:
        switch (toStatus) {
          case 'published':
            return {
              title: '任务发布',
              description: '等待创作者申请',
            };
          case 'in_progress':
            return {
              title: '任务进行中',
              description: '创作者正在制作',
            };
          case 'submitted':
            return {
              title: '作品已提交',
              description: '等待发布者验收',
            };
          case 'completed':
            return {
              title: '任务已完成',
              description: '双方已确认完成',
            };
          case 'disputed':
            return {
              title: '仲裁中',
              description: '任务处于仲裁处理状态',
            };
          case 'arbitration_completed':
            return {
              title: '裁决完成',
              description: '平台已完成仲裁裁决',
            };
          case 'cancelled':
            return {
              title: '任务已取消',
              description: '任务被取消',
            };
          default:
            return {
              title: toStatus,
              description: '',
            };
        }
    }
  };

  if (history.length === 0) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-lg">任务进度追踪</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">暂无状态记录</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-lg">任务进度追踪</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {history.map((item, index) => {
            const statusInfo = getStatusLabel(item.change_type, item.to_status, item.metadata);
            const isLast = index === history.length - 1;

            return (
              <div key={item.id} className="flex gap-4">
                {/* 时间轴线 */}
                <div className="flex flex-col items-center">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full bg-muted">
                    {getStatusIcon(item.change_type, item.to_status)}
                  </div>
                  {!isLast && (
                    <div className="w-0.5 h-full min-h-[40px] bg-border mt-2" />
                  )}
                </div>

                {/* 内容 */}
                <div className="flex-1 pb-4">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-medium">{statusInfo.title}</h4>
                    <TaskStatusBadge status={item.to_status} />
                  </div>
                  {statusInfo.description && (
                    <p className="text-sm text-muted-foreground mb-2">
                      {statusInfo.description}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(item.created_at), 'yyyy年MM月dd日 HH:mm', { locale: zhCN })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
