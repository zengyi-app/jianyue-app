import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { TaskSubmission } from '@/types/types';
import { ExternalLink, FileText, Calendar, MessageSquare } from 'lucide-react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

interface SubmissionHistoryProps {
  submissions: TaskSubmission[];
  onViewSubmission?: (submission: TaskSubmission) => void;
}

export function SubmissionHistory({ submissions, onViewSubmission }: SubmissionHistoryProps) {
  if (submissions.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          暂无提交记录
        </CardContent>
      </Card>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary">待审核</Badge>;
      case 'approved':
        return <Badge className="bg-green-500">已确认</Badge>;
      case 'rejected':
        return <Badge variant="destructive">已退回</Badge>;
      default:
        return null;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="w-4 h-4" />
          提交历史
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {submissions.map((submission) => (
          <div
            key={submission.id}
            className="p-4 border rounded-lg space-y-3 hover:bg-muted/50 transition-colors"
          >
            {/* 头部信息 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">第 {submission.version} 版</span>
                {getStatusBadge(submission.status)}
              </div>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {format(new Date(submission.created_at), 'MM-dd HH:mm', { locale: zhCN })}
              </span>
            </div>

            {/* 作品链接 */}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">作品链接</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 text-sm truncate text-primary">
                  {submission.submission_url}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.open(submission.submission_url, '_blank')}
                >
                  <ExternalLink className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* 作品说明 */}
            {submission.description && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">作品说明</p>
                <p className="text-sm line-clamp-2">{submission.description}</p>
              </div>
            )}

            {/* 反馈意见 */}
            {submission.feedback && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MessageSquare className="w-3 h-3" />
                  反馈意见
                </p>
                <p className="text-sm bg-muted p-2 rounded">{submission.feedback}</p>
              </div>
            )}

            {/* 查看详情按钮 */}
            {onViewSubmission && (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => onViewSubmission(submission)}
              >
                查看详情
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
