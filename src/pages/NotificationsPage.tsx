import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { getNotifications, markNotificationAsRead, markAllNotificationsAsRead } from '@/db/api';
import type { Notification, NotificationType } from '@/types/types';
import { Bell, CheckCheck, Clock } from 'lucide-react';
import { toast } from 'sonner';

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      loadNotifications();
    }
  }, [user]);

  const loadNotifications = async () => {
    if (!user) return;
    
    setLoading(true);
    try {
      const data = await getNotifications(user.id);
      setNotifications(data);
    } catch (error) {
      console.error('加载通知失败:', error);
      toast.error('加载通知失败');
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    try {
      // 标记为已读
      if (!notification.is_read) {
        await markNotificationAsRead(notification.id);
        setNotifications(prev =>
          prev.map(n => n.id === notification.id ? { ...n, is_read: true } : n)
        );
      }

      // 财务通知跳转到钱包页面
      if (notification.type === 'financial') {
        navigate('/wallet');
        return;
      }

      // 跳转到相关页面
      const actionUrl = notification.metadata?.action_url;
      if (actionUrl) {
        navigate(actionUrl);
      }
    } catch (error) {
      console.error('处理通知失败:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (!user) return;

    try {
      await markAllNotificationsAsRead(user.id);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success('已全部标记为已读');
    } catch (error) {
      console.error('标记已读失败:', error);
      toast.error('标记已读失败');
    }
  };

  const getNotificationIcon = (type: NotificationType) => {
    const iconMap: Record<NotificationType, string> = {
      task_apply: '📝',
      apply_full: '📊',
      match_success: '🎉',
      selected: '✨',
      application_rejected: '❌',
      rejected: '❌',
      work_submitted: '📤',
      review_passed: '✅',
      need_revision: '🔄',
      task_completed: '🎊',
      task_confirmed: '✅',
      task_cancelled: '🚫',
      task_update: '📢',
      quota_released: '🔓',
      review_reminder: '⏰',
      review_received: '⭐',
      credit_updated: '⭐',
      badge_upgrade: '🏆',
      deadline_reminder: '⚠️',
      financial: '💰',
    };
    return iconMap[type] || '📢';
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return '刚刚';
    if (diffMins < 60) return `${diffMins}分钟前`;
    if (diffHours < 24) return `${diffHours}小时前`;
    if (diffDays < 7) return `${diffDays}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  const groupNotificationsByDate = (notifications: Notification[]) => {
    const groups: { title: string; notifications: Notification[] }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const todayNotifications = notifications.filter(n => {
      const date = new Date(n.created_at);
      return date >= today;
    });

    const yesterdayNotifications = notifications.filter(n => {
      const date = new Date(n.created_at);
      return date >= yesterday && date < today;
    });

    const olderNotifications = notifications.filter(n => {
      const date = new Date(n.created_at);
      return date < yesterday;
    });

    if (todayNotifications.length > 0) {
      groups.push({ title: '今日', notifications: todayNotifications });
    }
    if (yesterdayNotifications.length > 0) {
      groups.push({ title: '昨日', notifications: yesterdayNotifications });
    }
    if (olderNotifications.length > 0) {
      groups.push({ title: '更早', notifications: olderNotifications });
    }

    return groups;
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;
  const groups = groupNotificationsByDate(notifications);

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">通知中心</h1>
            {unreadCount > 0 && (
              <p className="text-sm text-muted-foreground">
                {unreadCount} 条未读通知
              </p>
            )}
          </div>
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllAsRead}
            >
              <CheckCheck className="w-4 h-4 mr-1" />
              全部已读
            </Button>
          )}
        </div>

        {/* 通知列表 */}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="flex gap-3">
                    <Skeleton className="w-10 h-10 rounded-full bg-muted shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-5 w-3/4 bg-muted" />
                      <Skeleton className="h-4 w-full bg-muted" />
                      <Skeleton className="h-3 w-20 bg-muted" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Bell className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">暂无通知</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {groups.map((group, groupIndex) => (
              <div key={groupIndex} className="space-y-3">
                <h2 className="text-sm font-semibold text-muted-foreground px-1">
                  {group.title}
                </h2>
                <div className="space-y-3">
                  {group.notifications.map((notification) => (
                    <Card
                      key={notification.id}
                      className={`cursor-pointer transition-all hover:shadow-md ${
                        !notification.is_read ? 'bg-accent/5 border-primary/20' : ''
                      }`}
                      onClick={() => handleNotificationClick(notification)}
                    >
                      <CardContent className="p-4">
                        <div className="flex gap-3">
                          {/* 图标 */}
                          <div className="shrink-0 w-10 h-10 flex items-center justify-center text-2xl bg-background rounded-full">
                            {getNotificationIcon(notification.type)}
                          </div>

                          {/* 内容 */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <h3 className={`font-semibold ${!notification.is_read ? 'text-foreground' : 'text-muted-foreground'}`}>
                                {notification.title}
                              </h3>
                              {!notification.is_read && (
                                <Badge variant="default" className="shrink-0 h-5 px-1.5">
                                  新
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-3 mb-2">
                              {notification.content}
                            </p>
                            
                            {/* 匹配成功通知的特殊标签 */}
                            {(notification.type === 'match_success' || notification.type === 'selected') && (
                              <div className="mb-2">
                                <Badge variant="secondary" className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20">
                                  💬 专属聊天通道已开启
                                </Badge>
                              </div>
                            )}
                            
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="w-3 h-3" />
                              <span>{formatTime(notification.created_at)}</span>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
