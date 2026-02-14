// 信用分变动历史组件
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TrendingUp, TrendingDown, FileText } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

interface CreditHistory {
  id: string;
  user_id: string;
  task_id: string | null;
  action_type: string;
  task_weight: number | null;
  base_score_change: number;
  adjustment_factor: number;
  actual_score_change: number;
  score_before: number;
  score_after: number;
  description: string | null;
  created_at: string;
}

interface CreditHistoryListProps {
  userId: string;
  limit?: number;
}

const ACTION_TYPE_LABELS: Record<string, string> = {
  task_completed: '完成任务',
  ontime_delivery: '按时交付',
  good_rating: '获得好评',
  overtime_delivery: '超时交付',
  bad_rating: '收到差评',
  creator_cancel: '创作者取消',
  publisher_cancel: '发布者取消',
};

export default function CreditHistoryList({ userId, limit = 20 }: CreditHistoryListProps) {
  const [history, setHistory] = useState<CreditHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHistory();
  }, [userId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const query = supabase
        .from('credit_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (limit) {
        query.limit(limit);
      }

      const { data, error } = await query;

      if (error) throw error;

      setHistory(data || []);
    } catch (error) {
      console.error('获取信用分历史失败:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            信用分变动记录
          </CardTitle>
          <CardDescription>加载中...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (history.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            信用分变动记录
          </CardTitle>
          <CardDescription>暂无信用分变动记录</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="w-5 h-5" />
          信用分变动记录
        </CardTitle>
        <CardDescription>
          最近{history.length}条信用分变动记录
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px] pr-4">
          <div className="space-y-3">
            {history.map((record) => (
              <div
                key={record.id}
                className="flex items-start justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
              >
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={record.actual_score_change > 0 ? 'default' : 'destructive'}>
                      {ACTION_TYPE_LABELS[record.action_type] || record.action_type}
                    </Badge>
                    {record.task_weight && (
                      <span className="text-xs text-muted-foreground">
                        权重: {record.task_weight.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {record.description || ACTION_TYPE_LABELS[record.action_type]}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {formatDistanceToNow(new Date(record.created_at), {
                        addSuffix: true,
                        locale: zhCN,
                      })}
                    </span>
                    {record.adjustment_factor !== 1.0 && (
                      <span className="text-xs">
                        (调节系数: {record.adjustment_factor.toFixed(2)})
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 ml-4">
                  <div className="flex items-center gap-1">
                    {record.actual_score_change > 0 ? (
                      <TrendingUp className="w-4 h-4 text-green-600" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-red-600" />
                    )}
                    <span
                      className={`text-lg font-bold ${
                        record.actual_score_change > 0 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {record.actual_score_change > 0 ? '+' : ''}
                      {record.actual_score_change.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {record.score_before.toFixed(0)} → {record.score_after.toFixed(0)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
