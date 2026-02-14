import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { 
  MessageSquare, 
  Send, 
  AlertTriangle, 
  EyeOff, 
  User,
  Star,
  Info
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { 
  getTaskQA, 
  createTaskQA, 
  replyTaskQA, 
  foldTaskQA, 
  reportTaskQA,
  checkQAPermission 
} from '@/db/api';
import { formatUserDisplayName, formatRelativeTime } from '@/utils/format';
import { 
  checkContent, 
  getQuickTags, 
  getInputPlaceholder, 
  getRulesText 
} from '@/utils/sensitiveWords';
import type { TaskQAWithUser } from '@/types/types';

interface TaskQASectionProps {
  taskId: string;
  publisherId: string; // 任务发布者ID
}

export default function TaskQASection({ taskId, publisherId }: TaskQASectionProps) {
  const { user } = useAuth();
  const [qaList, setQAList] = useState<TaskQAWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [content, setContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [canPost, setCanPost] = useState(false);
  const [permissionReason, setPermissionReason] = useState('');
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [reportingQAId, setReportingQAId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const isPublisher = user?.id === publisherId;

  // 加载问答列表
  useEffect(() => {
    loadQA();
  }, [taskId]);

  // 检查发言权限
  useEffect(() => {
    if (user?.id && !isPublisher) {
      checkPermission();
    }
  }, [user?.id, isPublisher]);

  const loadQA = async () => {
    try {
      setLoading(true);
      const data = await getTaskQA(taskId);
      setQAList(data as TaskQAWithUser[]);
    } catch (error) {
      console.error('加载问答失败:', error);
      toast.error('加载问答失败');
    } finally {
      setLoading(false);
    }
  };

  const checkPermission = async () => {
    if (!user?.id) return;
    try {
      const result = await checkQAPermission(user.id);
      setCanPost(result.canPost);
      setPermissionReason(result.reason);
    } catch (error) {
      console.error('检查权限失败:', error);
    }
  };

  // 发表留言
  const handleSubmit = async () => {
    if (!content.trim()) {
      toast.error('请输入留言内容');
      return;
    }

    // 敏感词检查
    const checkResult = checkContent(content);
    if (!checkResult.isValid) {
      toast.error(`内容违规：${checkResult.reasons.join('；')}`);
      return;
    }

    try {
      setSubmitting(true);
      await createTaskQA(taskId, content.trim());
      toast.success('留言发表成功');
      setContent('');
      await loadQA();
    } catch (error: any) {
      console.error('发表留言失败:', error);
      toast.error(error.message || '发表留言失败');
    } finally {
      setSubmitting(false);
    }
  };

  // 回复留言
  const handleReply = async (parentId: string) => {
    if (!replyContent.trim()) {
      toast.error('请输入回复内容');
      return;
    }

    // 敏感词检查
    const checkResult = checkContent(replyContent);
    if (!checkResult.isValid) {
      toast.error(`内容违规：${checkResult.reasons.join('；')}`);
      return;
    }

    try {
      setSubmitting(true);
      await replyTaskQA(parentId, replyContent.trim());
      toast.success('回复成功');
      setReplyContent('');
      setReplyingTo(null);
      await loadQA();
    } catch (error: any) {
      console.error('回复失败:', error);
      toast.error(error.message || '回复失败');
    } finally {
      setSubmitting(false);
    }
  };

  // 折叠留言
  const handleFold = async (qaId: string) => {
    try {
      await foldTaskQA(qaId);
      toast.success('留言已折叠');
      await loadQA();
    } catch (error: any) {
      console.error('折叠失败:', error);
      toast.error(error.message || '折叠失败');
    }
  };

  // 举报留言
  const handleReport = async () => {
    if (!reportingQAId || !reportReason.trim()) {
      toast.error('请填写举报原因');
      return;
    }

    try {
      await reportTaskQA(reportingQAId, reportReason.trim());
      toast.success('举报成功，我们会尽快处理');
      setReportDialogOpen(false);
      setReportingQAId(null);
      setReportReason('');
    } catch (error: any) {
      console.error('举报失败:', error);
      toast.error(error.message || '举报失败');
    }
  };

  // 快捷标签点击
  const handleQuickTag = (tag: string) => {
    setContent(prev => prev ? `${prev} #${tag}` : `#${tag} `);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5" />
          任务问答区
          <Badge variant="secondary" className="ml-2">
            {qaList.length} 条留言
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 规则提示 */}
        <Alert>
          <Info className="w-4 h-4" />
          <AlertDescription className="text-sm">
            {getRulesText()}
          </AlertDescription>
        </Alert>

        {/* 发言输入框 */}
        {user && !isPublisher && (
          <div className="space-y-3">
            {canPost ? (
              <>
                {/* 快捷标签 */}
                <div className="flex flex-wrap gap-2">
                  {getQuickTags().map(tag => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                      onClick={() => handleQuickTag(tag)}
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>

                {/* 输入框 */}
                <div className="space-y-2">
                  <Textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={getInputPlaceholder()}
                    rows={3}
                    maxLength={500}
                    disabled={submitting}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {content.length}/500
                    </span>
                    <Button
                      onClick={handleSubmit}
                      disabled={submitting || !content.trim()}
                      size="sm"
                    >
                      <Send className="w-4 h-4 mr-2" />
                      发表留言
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <Alert variant="destructive">
                <AlertTriangle className="w-4 h-4" />
                <AlertDescription>{permissionReason}</AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {/* 问答列表 */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <Card key={i}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-32 bg-muted" />
                      <Skeleton className="h-3 w-24 bg-muted" />
                    </div>
                  </div>
                  <Skeleton className="h-16 w-full bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : qaList.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>暂无留言，快来发表第一条吧</p>
          </div>
        ) : (
          <div className="space-y-4">
            {qaList.map(qa => (
              <Card key={qa.id}>
                <CardContent className="p-4 space-y-3">
                  {/* 留言者信息 */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar className="w-10 h-10">
                        <AvatarImage src={qa.user?.avatar_url} />
                        <AvatarFallback>
                          <User className="w-5 h-5" />
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {formatUserDisplayName(qa.user?.nickname, qa.user?.phone)}
                          </span>
                          {qa.credit_score && (
                            <Badge variant="secondary" className="text-xs">
                              <Star className="w-3 h-3 mr-1 fill-yellow-400 text-yellow-400" />
                              {qa.credit_score}分
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatRelativeTime(qa.created_at)}
                        </span>
                      </div>
                    </div>

                    {/* 操作按钮 */}
                    <div className="flex items-center gap-2">
                      {isPublisher && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleFold(qa.id)}
                        >
                          <EyeOff className="w-4 h-4 mr-1" />
                          折叠
                        </Button>
                      )}
                      {user && !isPublisher && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReportingQAId(qa.id);
                            setReportDialogOpen(true);
                          }}
                        >
                          <AlertTriangle className="w-4 h-4 mr-1" />
                          举报
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* 留言内容 */}
                  <p className="text-sm whitespace-pre-wrap">{qa.content}</p>

                  {/* 回复列表 */}
                  {qa.replies && qa.replies.length > 0 && (
                    <div className="pl-4 border-l-2 border-muted space-y-3 mt-3">
                      {qa.replies.map(reply => (
                        <div key={reply.id} className="space-y-2">
                          <div className="flex items-center gap-2">
                            <Avatar className="w-6 h-6">
                              <AvatarImage src={reply.user?.avatar_url} />
                              <AvatarFallback>
                                <User className="w-3 h-3" />
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-sm font-medium">
                              {formatUserDisplayName(reply.user?.nickname, reply.user?.phone)}
                            </span>
                            <Badge variant="default" className="text-xs">
                              发布者
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {formatRelativeTime(reply.created_at)}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground pl-8">
                            {reply.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 回复输入框 */}
                  {isPublisher && (
                    <>
                      {replyingTo === qa.id ? (
                        <div className="space-y-2 pt-3 border-t">
                          <Textarea
                            value={replyContent}
                            onChange={(e) => setReplyContent(e.target.value)}
                            placeholder="输入回复内容..."
                            rows={2}
                            maxLength={500}
                            disabled={submitting}
                          />
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground">
                              {replyContent.length}/500
                            </span>
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setReplyingTo(null);
                                  setReplyContent('');
                                }}
                              >
                                取消
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleReply(qa.id)}
                                disabled={submitting || !replyContent.trim()}
                              >
                                发送回复
                              </Button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setReplyingTo(qa.id)}
                          className="mt-2"
                        >
                          回复
                        </Button>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* 举报对话框 */}
        <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>举报留言</DialogTitle>
              <DialogDescription>
                请说明举报原因，我们会尽快处理
              </DialogDescription>
            </DialogHeader>
            <Textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="请详细说明举报原因..."
              rows={4}
              maxLength={200}
            />
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setReportDialogOpen(false);
                  setReportingQAId(null);
                  setReportReason('');
                }}
              >
                取消
              </Button>
              <Button onClick={handleReport} disabled={!reportReason.trim()}>
                提交举报
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
