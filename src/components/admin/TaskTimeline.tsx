/**
 * 任务追踪时间线组件
 * 直接复用现有的 TaskStatusTimeline 组件，展示任务从发布到纠纷的完整生命周期
 */
import { useEffect, useState } from 'react';
import { TaskStatusTimeline } from '@/components/TaskStatusTimeline';
import { getTaskStatusHistory } from '@/db/api';
import type { TaskStatusHistory } from '@/types/types';

interface TaskTimelineProps {
  taskId: string;
}

export default function TaskTimeline({ taskId }: TaskTimelineProps) {
  const [history, setHistory] = useState<TaskStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadHistory();
  }, [taskId]);

  const loadHistory = async () => {
    try {
      const data = await getTaskStatusHistory(taskId);
      setHistory(data);
    } catch (error) {
      console.error('加载任务状态历史失败:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  // 直接使用现有的 TaskStatusTimeline 组件
  return <TaskStatusTimeline history={history} />;
}
