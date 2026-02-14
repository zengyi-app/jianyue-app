import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { getMyPublishedTasks, getMyApplications, getTaskStatusForUser } from '@/db/api';
import type { Task, TaskApplication } from '@/types/types';
import { Clock, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import { TaskStatusBadge } from '@/components/TaskStatusBadge';

interface AdminUserTaskSummaryProps {
  userId: string;
}

export function AdminUserTaskSummary({ userId }: AdminUserTaskSummaryProps) {
  const [publishedTasks, setPublishedTasks] = useState<Task[]>([]);
  const [applications, setApplications] = useState<TaskApplication[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (userId) {
      loadUserTasks();
    }
  }, [userId]);

  const loadUserTasks = async () => {
    setLoading(true);
    try {
      const [published, applied] = await Promise.all([
        getMyPublishedTasks(userId),
        getMyApplications(userId),
      ]);
      setPublishedTasks(published);
      setApplications(applied);
    } catch (error) {
      console.error('加载任务失败:', error);
      toast.error('加载任务失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">任务总览</h2>
      
      <Tabs defaultValue="published" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="published">该用户发布的</TabsTrigger>
          <TabsTrigger value="applied">该用户申请的</TabsTrigger>
        </TabsList>

        <TabsContent value="published" className="space-y-3 mt-4">
          {loading ? (
            Array.from({ length: 2 }).map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-12 w-full" />
                </CardContent>
              </Card>
            ))
          ) : publishedTasks.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
              暂无发布的任务
            </div>
          ) : (
            publishedTasks.map((task) => (
              <Link key={task.id} to={`/tasks/${task.id}`}>
                <Card className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base line-clamp-1">{task.title}</CardTitle>
                      <TaskStatusBadge 
                        status={getTaskStatusForUser(task, userId)} 
                      />
                    </div>
                    <CardDescription className="line-clamp-1 text-xs">
                      {task.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pb-3">
                    <div className="flex items-center gap-3 text-xs">
                      <div className="flex items-center gap-1 text-primary font-semibold">
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>¥{task.budget}</span>
                      </div>
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{new Date(task.deadline).toLocaleDateString()}</span>
                      </div>
                      {task.status === 'published' && (
                        <Badge variant="secondary" className="text-[10px] h-4">
                          {task.applications_count}/{task.max_applications}人申请
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))
          )}
        </TabsContent>

        <TabsContent value="applied" className="space-y-3 mt-4">
          {loading ? (
            Array.from({ length: 2 }).map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-12 w-full" />
                </CardContent>
              </Card>
            ))
          ) : applications.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
              暂无申请的任务
            </div>
          ) : (
            applications.map((application) => (
              <Link key={application.id} to={`/tasks/${application.task_id}`}>
                <Card className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base line-clamp-1">
                        {application.task?.title}
                      </CardTitle>
                      <TaskStatusBadge 
                        status={application.task 
                          ? getTaskStatusForUser(application.task, userId, application) 
                          : application.status
                        } 
                      />
                    </div>
                    <CardDescription className="line-clamp-1 text-xs">
                      {application.task?.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pb-3">
                    <div className="flex items-center gap-3 text-xs">
                      {application.task && (
                        <>
                          <div className="flex items-center gap-1 text-primary font-semibold">
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>¥{application.task.budget}</span>
                          </div>
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{new Date(application.task.deadline).toLocaleDateString()}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
