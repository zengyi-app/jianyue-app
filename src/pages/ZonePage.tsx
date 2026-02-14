import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getZoneConfig } from '@/config/zones';
import { getTasksByZone } from '@/db/api';
import type { Task, ZoneType } from '@/types/types';
import { toast } from 'sonner';
import { ArrowLeft, Plus, Calendar, DollarSign, Users, Info } from 'lucide-react';
import { formatDeadlineShort, isDeadlineSoon, isDeadlinePassed } from '@/utils/time';
import { cn } from '@/lib/utils';

export default function ZonePage() {
  const { zoneType } = useParams<{ zoneType: ZoneType }>();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const zoneConfig = zoneType ? getZoneConfig(zoneType as ZoneType) : null;

  useEffect(() => {
    if (!zoneType || !zoneConfig) {
      toast.error('专区不存在');
      navigate('/');
      return;
    }

    loadTasks();
  }, [zoneType]);

  const loadTasks = async () => {
    if (!zoneType) return;

    try {
      setLoading(true);
      const data = await getTasksByZone(zoneType as ZoneType);
      setTasks(data);
    } catch (error) {
      console.error('加载任务失败:', error);
      toast.error('加载任务失败');
    } finally {
      setLoading(false);
    }
  };

  if (!zoneConfig) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 专区头部 */}
      <div className={`bg-gradient-to-r ${zoneConfig.color} text-white py-12`}>
        <div className="container mx-auto px-4">
          <Button
            variant="ghost"
            className="text-white hover:bg-white/20 mb-4"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            返回首页
          </Button>

          <div className="flex items-center gap-4 mb-4">
            <span className="text-6xl">{zoneConfig.icon}</span>
            <div>
              <h1 className="text-4xl font-bold mb-2">{zoneConfig.name}</h1>
              <p className="text-lg opacity-90">{zoneConfig.description}</p>
            </div>
          </div>

          <div className="flex gap-4 mt-6">
            <Button
              size="lg"
              variant="secondary"
              className="bg-white text-primary hover:bg-white/90 hover:text-primary/90 font-semibold shadow-lg"
              onClick={() => navigate(`/publish?zone=${zoneType}`)}
            >
              <Plus className="w-5 h-5 mr-2" />
              发布{zoneConfig.name}任务
            </Button>
          </div>
        </div>
      </div>

      {/* 任务列表 */}
      <div className="container mx-auto px-4 py-8">
        {/* 免费专区公告 */}
        {zoneType === 'free' && (
          <Alert className="mb-8 border-purple-200 bg-purple-50 text-purple-900 shadow-sm">
            <Info className="w-5 h-5 !text-purple-600" />
            <AlertTitle className="text-purple-800 font-bold mb-1">免费专区使用规范</AlertTitle>
            <AlertDescription className="text-purple-700 leading-relaxed">
              免费专区旨在完成简单的体验性创作。请尊重创作者的劳动，发布明确、微小的任务。平台严禁任何形式的商业套利或过度要求，违规者将被限制权限。
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold">
            {zoneConfig.name}任务列表
            <span className="text-muted-foreground text-lg ml-2">
              ({tasks.length}个任务)
            </span>
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4 bg-muted" />
                  <Skeleton className="h-4 w-1/2 bg-muted mt-2" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-20 w-full bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="text-6xl mb-4">{zoneConfig.icon}</div>
              <p className="text-muted-foreground text-lg mb-4">
                {zoneConfig.name}暂无任务
              </p>
              <Button onClick={() => navigate(`/publish?zone=${zoneType}`)}>
                <Plus className="w-4 h-4 mr-2" />
                发布第一个任务
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tasks.map((task) => (
              <Card
                key={task.id}
                className="hover:shadow-lg transition-shadow cursor-pointer overflow-hidden"
                onClick={() => navigate(`/tasks/${task.id}`)}
              >
                <CardHeader className="p-3 pb-2 md:p-6">
                  <div className="flex items-start justify-between gap-3 w-full overflow-hidden">
                    <CardTitle className="text-sm md:text-lg font-bold truncate flex-1 min-w-0">
                      {task.title}
                    </CardTitle>
                    <Badge
                      variant={
                        task.status === 'published'
                          ? 'default'
                          : task.status === 'in_progress'
                            ? 'secondary'
                            : 'outline'
                      }
                      className="whitespace-nowrap shrink-0 text-[9px] md:text-xs h-5 md:h-auto"
                    >
                      {task.status === 'published'
                        ? '可申请'
                        : task.status === 'in_progress'
                          ? '进行中'
                          : task.status === 'submitted'
                            ? '待验收'
                            : task.status === 'completed'
                              ? '已完成'
                              : '已取消'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="px-3 pb-3 md:px-6 md:pb-6 pt-0 space-y-2 md:space-y-3">
                  <p className="text-xs md:text-sm text-muted-foreground line-clamp-1 md:line-clamp-2 break-all">
                    {task.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 md:gap-x-4 gap-y-1 md:gap-y-2 text-xs md:text-sm">
                    <div className="flex items-center gap-1 text-orange-600 font-semibold">
                      <DollarSign className="w-3.5 h-3.5 md:w-4 md:h-4" />
                      <span>¥{task.budget}</span>
                    </div>
                    <div className={cn(
                      "flex items-center gap-1",
                      isDeadlinePassed(task.deadline) && "text-muted-foreground",
                      isDeadlineSoon(task.deadline) && "text-destructive"
                    )}>
                      <Calendar className="w-3.5 h-3.5 md:w-4 md:h-4" />
                      <span>
                        {formatDeadlineShort(task.deadline)}
                      </span>
                    </div>
                  </div>

                  {/* 标签 - 移动端隐藏 */}
                  {task.tags && task.tags.length > 0 && (
                    <div className="hidden md:flex flex-wrap gap-1">
                      {task.tags.slice(0, 3).map((tag, index) => (
                        <Badge key={index} variant="outline" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                      {task.tags.length > 3 && (
                        <Badge variant="outline" className="text-xs">
                          +{task.tags.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}

                  {/* 申请人数 */}
                  <div className="flex items-center gap-1 text-[10px] md:text-xs text-muted-foreground pt-1.5 md:pt-2 border-t">
                    <Users className="w-3 h-3 md:w-3.5 md:h-3.5" />
                    <span>
                      {task.applications_count || 0}/{task.max_applications || 15}人
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
