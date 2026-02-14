import { Badge } from '@/components/ui/badge';
import type { TaskStatus, ApplicationStatus } from '@/types/types';

interface TaskStatusBadgeProps {
  status: TaskStatus | ApplicationStatus | string;
  className?: string;
}

export function TaskStatusBadge({ status, className }: TaskStatusBadgeProps) {
  const getStatusConfig = (status: string) => {
    switch (status) {
      // 任务状态 - 可申请/待接取：蓝色
      case 'published':
      case '可申请':
      case '待接取':
        return { 
          variant: 'default' as const, 
          label: status === 'published' ? '可申请' : status,
          className: 'bg-blue-500 hover:bg-blue-600 text-white'
        };
      
      // 申请中/待处理：蓝色
      case '申请中':
        return { 
          variant: 'default' as const, 
          label: status,
          className: 'bg-blue-500 hover:bg-blue-600 text-white'
        };
      
      // 进行中：橙色
      case 'in_progress':
      case '进行中':
        return { 
          variant: 'default' as const, 
          label: '进行中',
          className: 'bg-orange-500 hover:bg-orange-600 text-white'
        };
      
      // 待验收/待提交：紫色
      case 'submitted':
      case '待验收':
      case '待提交':
        return { 
          variant: 'default' as const, 
          label: status === 'submitted' ? '待验收' : status,
          className: 'bg-purple-500 hover:bg-purple-600 text-white'
        };
      
      // 已完成：绿色
      case 'completed':
      case '已完成':
        return { 
          variant: 'default' as const, 
          label: '已完成', 
          className: 'bg-green-500 hover:bg-green-600 text-white' 
        };
      
      // 平台已裁决完成：橙色
      case 'arbitration_completed':
      case '平台已裁决完成':
        return { 
          variant: 'default' as const, 
          label: '平台已裁决完成',
          className: 'bg-orange-600 hover:bg-orange-700 text-white'
        };
      
      // 已取消：红色
      case 'cancelled':
      case '已取消':
        return { 
          variant: 'default' as const, 
          label: '已取消',
          className: 'bg-red-500 hover:bg-red-600 text-white'
        };

      // 仲裁中：深靛蓝色，带脉冲动画以示警示但区别于已取消的红色
      case 'disputed':
      case '仲裁中':
        return { 
          variant: 'default' as const, 
          label: '仲裁中',
          className: 'bg-indigo-600 hover:bg-indigo-700 text-white animate-pulse'
        };
      
      // 申请状态 - 已申请：蓝色
      case 'pending':
      case '已申请':
        return { 
          variant: 'default' as const, 
          label: '已申请',
          className: 'bg-blue-500 hover:bg-blue-600 text-white'
        };
      
      // 已接受：绿色
      case 'accepted':
        return { 
          variant: 'default' as const, 
          label: '已接受',
          className: 'bg-green-500 hover:bg-green-600 text-white'
        };
      
      // 已拒绝：红色
      case 'rejected':
      case '已拒绝':
        return { 
          variant: 'default' as const, 
          label: '已拒绝',
          className: 'bg-red-500 hover:bg-red-600 text-white'
        };
      
      // 已关闭：灰色
      case '已关闭':
        return { 
          variant: 'default' as const, 
          label: '已关闭',
          className: 'bg-gray-500 hover:bg-gray-600 text-white'
        };
      
      default:
        return { 
          variant: 'default' as const, 
          label: status,
          className: 'bg-gray-500 hover:bg-gray-600 text-white'
        };
    }
  };

  const config = getStatusConfig(status);
  
  return (
    <Badge 
      variant={config.variant} 
      className={config.className || className}
    >
      {config.label}
    </Badge>
  );
}
