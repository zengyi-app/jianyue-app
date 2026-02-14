/**
 * 嵌入式任务聊天组件
 * 用于管理员在仲裁页面查看和参与任务聊天
 * 支持 Supabase Realtime 实时推送
 * 支持查看作品提交和验收历史
 */
import { useEffect, useState, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { SubmissionHistory } from '@/components/SubmissionHistory';
import { adminGetTaskChats, adminSendTaskChatMessage } from '@/db/admin';
import { getTaskSubmissions } from '@/db/api';
import { supabase } from '@/db/supabase';
import type { TaskChat, TaskSubmission } from '@/types/types';
import { Send, MessageSquare, Shield, User, FileCheck, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

interface TaskChatEmbedProps {
  taskId: string;
  adminId: string;
  publisherId: string;
  creatorId: string;
  publisherName?: string;
  creatorName?: string;
}

export default function TaskChatEmbed({
  taskId,
  adminId,
  publisherId,
  creatorId,
  publisherName = '发布者',
  creatorName = '创作者',
}: TaskChatEmbedProps) {
  const [chats, setChats] = useState<TaskChat[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [showSubmissionHistory, setShowSubmissionHistory] = useState(false);
  const [latestSubmission, setLatestSubmission] = useState<TaskSubmission | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadChats();
    loadSubmissions(); // 加载作品提交历史
    
    // 订阅 Supabase Realtime，监听新消息
    const channel = supabase
      .channel(`task_chat_${taskId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'task_chats',
          filter: `task_id=eq.${taskId}`,
        },
        (payload) => {
          console.log('管理员端收到新消息:', payload);
          // Realtime 推送的数据不包含关联的 sender 信息
          // 需要重新加载完整的聊天记录
          loadChats();
          // 滚动到底部
          setTimeout(scrollToBottom, 100);
        }
      )
      .subscribe();

    // 清理订阅
    return () => {
      supabase.removeChannel(channel);
    };
  }, [taskId]);

  useEffect(() => {
    scrollToBottom();
  }, [chats]);

  const loadChats = async () => {
    try {
      // 使用管理员专用的函数获取任务的所有聊天记录
      // 不进行用户过滤，显示完整的1V1聊天历史
      const data = await adminGetTaskChats(taskId);
      setChats(data);
    } catch (error) {
      console.error('加载聊天记录失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadSubmissions = async () => {
    try {
      const data = await getTaskSubmissions(taskId);
      setSubmissions(data);
      // 获取最新的提交
      if (data.length > 0) {
        const latest = data.reduce((prev, current) => 
          new Date(current.created_at) > new Date(prev.created_at) ? current : prev
        );
        setLatestSubmission(latest);
      }
    } catch (error) {
      console.error('加载作品提交历史失败:', error);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async () => {
    if (!message.trim()) {
      toast.error('请输入消息内容');
      return;
    }

    try {
      setSending(true);
      
      // 使用管理员专用的发送消息函数
      // 这个函数会自动广播给任务双方（发布者和创作者）
      await adminSendTaskChatMessage(taskId, message.trim(), undefined, adminId);
      
      toast.success('消息已发送给任务双方');
      setMessage('');
      await loadChats();
    } catch (error) {
      console.error('发送消息失败:', error);
      toast.error('发送消息失败');
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getUserDisplayName = (chat: TaskChat) => {
    // 优先使用 sender_type 字段判断
    if (chat.sender_type === 'admin') {
      return '平台仲裁员';
    }
    if (chat.sender_id === publisherId) {
      return publisherName;
    } else if (chat.sender_id === creatorId) {
      return creatorName;
    }
    return chat.sender?.nickname || '未知用户';
  };

  const getUserRole = (chat: TaskChat): 'admin' | 'publisher' | 'creator' | 'unknown' => {
    // 优先使用 sender_type 字段判断
    if (chat.sender_type === 'admin') return 'admin';
    if (chat.sender_id === publisherId) return 'publisher';
    if (chat.sender_id === creatorId) return 'creator';
    return 'unknown';
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            任务专属聊天
          </CardTitle>
          <CardDescription>查看任务双方的完整沟通记录</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="text-muted-foreground">加载中...</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5" />
          任务专属聊天
        </CardTitle>
        <CardDescription>查看任务双方的完整沟通记录，并参与三方沟通</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 管理员介入提示 */}
        <Alert className="bg-primary/5 border-primary/20">
          <Shield className="w-4 h-4 text-primary" />
          <AlertDescription className="text-sm">
            您作为平台仲裁员已介入此任务沟通，您的消息将实时推送给任务双方
          </AlertDescription>
        </Alert>

        {/* 聊天记录区域 */}
        <div
          ref={chatContainerRef}
          className="h-[400px] overflow-y-auto border rounded-lg p-4 space-y-4 bg-muted/20"
        >
          {chats.length === 0 ? (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              暂无聊天记录
            </div>
          ) : (
            <>
              {chats.map((chat) => {
                const role = getUserRole(chat);
                const isAdmin = role === 'admin';
                const isPublisher = role === 'publisher';

                return (
                  <div
                    key={chat.id}
                    className={cn(
                      'flex gap-3',
                      isAdmin && 'flex-col items-center'
                    )}
                  >
                    {/* 管理员消息特殊样式 */}
                    {isAdmin ? (
                      <div className="w-full max-w-2xl mx-auto">
                        <div className="flex items-center justify-center gap-2 mb-2">
                          <Badge variant="default" className="bg-primary">
                            <Shield className="w-3 h-3 mr-1" />
                            平台仲裁员
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(chat.created_at), 'HH:mm', { locale: zhCN })}
                          </span>
                        </div>
                        <div className="bg-primary/10 border-2 border-primary/30 rounded-lg p-4">
                          <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                            {chat.message}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* 普通用户消息 */}
                        <Avatar className="w-8 h-8 shrink-0">
                          <AvatarFallback>
                            <User className="w-4 h-4" />
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">
                              {getUserDisplayName(chat)}
                            </span>
                            <Badge variant={isPublisher ? 'default' : 'secondary'} className="text-xs">
                              {isPublisher ? '发布者' : '创作者'}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(chat.created_at), 'HH:mm', { locale: zhCN })}
                            </span>
                          </div>
                          <div className={cn(
                            'inline-block rounded-lg p-3 max-w-[80%]',
                            isPublisher 
                              ? 'bg-primary/10 text-foreground' 
                              : 'bg-muted text-foreground'
                          )}>
                            <p className="text-sm whitespace-pre-wrap break-words">
                              {chat.message}
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* 管理员发言输入框 */}
        <div className="space-y-2">
          {/* 作品提交历史按钮 */}
          {submissions.length > 0 && (
            <div className="space-y-2">
              {/* 最新提交状态 */}
              {latestSubmission && (
                <div className="p-3 bg-muted rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">最新作品提交状态</span>
                    {latestSubmission.status === 'pending' && (
                      <Badge variant="secondary">待审核</Badge>
                    )}
                    {latestSubmission.status === 'approved' && (
                      <Badge className="bg-green-500">已确认</Badge>
                    )}
                    {latestSubmission.status === 'rejected' && (
                      <Badge variant="destructive">已退回</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    第 {latestSubmission.version} 版 · {new Date(latestSubmission.created_at).toLocaleString('zh-CN')}
                  </p>
                </div>
              )}

              {/* 查看提交历史按钮 */}
              <Button 
                size="sm" 
                variant="outline"
                className="w-full"
                onClick={() => setShowSubmissionHistory(!showSubmissionHistory)}
              >
                <FileCheck className="w-4 h-4 mr-2" />
                {showSubmissionHistory ? '隐藏' : '查看'}作品提交历史（{submissions.length}）
              </Button>
            </div>
          )}

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Shield className="w-4 h-4 text-primary" />
            <span>仲裁员发言（将发送给任务双方）</span>
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="输入消息内容..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              disabled={sending}
              className="flex-1"
            />
            <Button
              onClick={handleSendMessage}
              disabled={sending || !message.trim()}
              size="icon"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            按 Enter 发送，Shift + Enter 换行
          </p>
        </div>
      </CardContent>

      {/* 作品提交历史弹窗 */}
      {showSubmissionHistory && submissions.length > 0 && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-background border rounded-lg max-w-4xl w-full max-h-[80vh] overflow-y-auto">
            <div className="sticky top-0 bg-background border-b p-4 flex items-center justify-between">
              <h2 className="font-bold">作品提交历史</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowSubmissionHistory(false)}
              >
                关闭
              </Button>
            </div>
            <div className="p-4">
              <SubmissionHistory
                submissions={submissions}
                onViewSubmission={(submission) => {
                  // 管理员只查看，不进行操作
                  console.log('查看作品提交:', submission);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
