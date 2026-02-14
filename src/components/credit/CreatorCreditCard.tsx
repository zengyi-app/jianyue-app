// 创作者信用卡片组件
import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, Award, CheckCircle2, Clock } from 'lucide-react';
import { CreditScore } from '@/types/types';
import { getCreditLevel } from '@/lib/credit';
import { supabase } from '@/db/supabase';
import CreditScoreExplanationDialog from './CreditScoreExplanationDialog';

interface CreatorCreditCardProps {
  userId: string;
}

export default function CreatorCreditCard({ userId }: CreatorCreditCardProps) {
  const [creditScore, setCreditScore] = useState<CreditScore | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCreditScore();
  }, [userId]);

  const fetchCreditScore = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('credit_scores')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw error;
      }

      // 如果没有信用分记录，显示默认值
      if (!data) {
        setCreditScore({
          user_id: userId,
          creator_score: 80,
          publisher_score: 80,
          creator_adjustment: 0,
          publisher_adjustment: 0,
          creator_completion_rate: 0,
          creator_ontime_rate: 0,
          creator_rating_rate: 0,
          weighted_creator_completion_rate: 0,
          weighted_creator_ontime_rate: 0,
          weighted_creator_rating_rate: 0,
          publisher_completion_rate: 0,
          publisher_rating_rate: 0,
          weighted_publisher_completion_rate: 0,
          weighted_publisher_rating_rate: 0,
          total_tasks_taken: 0,
          total_tasks_completed: 0,
          total_tasks_published: 0,
          total_task_weight_taken: 0,
          total_task_weight_completed: 0,
          total_task_weight_published: 0,
          total_good_ratings: 0,
          total_bad_ratings: 0,
          creator_good_reviews: 0,
          creator_bad_reviews: 0,
          publisher_good_reviews: 0,
          publisher_bad_reviews: 0,
          consecutive_good_ratings: 0,
          consecutive_ontime_deliveries: 0,
          updated_at: new Date().toISOString(),
        });
      } else {
        setCreditScore(data);
      }
    } catch (error) {
      console.error('获取创作者信用分失败:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            创作者信用
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!creditScore) {
    return null;
  }

  // 如果有评价记录或信用分不是默认值，说明用户已经参与过任务，应该显示实际信用分
  const hasCreatorData = 
    creditScore.total_tasks_taken > 0 || 
    creditScore.total_tasks_completed > 0 ||
    creditScore.creator_good_reviews > 0 ||
    creditScore.creator_bad_reviews > 0 ||
    creditScore.creator_score !== 80 ||
    (creditScore.creator_adjustment && creditScore.creator_adjustment !== 0);
  
  // 最终分数 = 系统分数 + 调整分数
  const creatorScore = hasCreatorData 
    ? ((creditScore.creator_score || 80) + (creditScore.creator_adjustment || 0))
    : 80;
  const levelInfo = getCreditLevel(creatorScore);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="bg-gradient-to-br from-primary/5 to-primary/10">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              创作者信用
            </CardTitle>
            <CardDescription>接取任务的信用表现</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className={levelInfo.color}>
              {levelInfo.label}
            </Badge>
            <CreditScoreExplanationDialog role="creator" currentScore={creatorScore} />
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {/* 信用分数 - 圆形展示 */}
        <div className="flex items-center justify-center">
          <div className="relative w-24 h-24">
            {/* 背景圆环 */}
            <svg className="w-24 h-24 transform -rotate-90">
              <circle
                cx="48"
                cy="48"
                r="42"
                stroke="currentColor"
                strokeWidth="6"
                fill="none"
                className="text-muted"
              />
              {/* 进度圆环 */}
              <circle
                cx="48"
                cy="48"
                r="42"
                stroke="currentColor"
                strokeWidth="6"
                fill="none"
                strokeDasharray={`${(creatorScore / 100) * 263.89} 263.89`}
                className="text-primary transition-all duration-1000 ease-out"
                strokeLinecap="round"
              />
            </svg>
            {/* 中心分数 */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-primary">{creatorScore}</span>
              <span className="text-[10px] text-muted-foreground">信用分</span>
            </div>
          </div>
        </div>

        {hasCreatorData ? (
          <>
            {/* 关键指标 - 卡片式 */}
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center p-2 bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 rounded-lg border border-green-200 dark:border-green-800">
                <div className="flex items-center justify-center mb-0.5">
                  <CheckCircle2 className="w-3 h-3 text-green-600 dark:text-green-400" />
                </div>
                <div className="text-lg font-bold text-green-700 dark:text-green-300">
                  {parseFloat(String(creditScore.creator_completion_rate || 0)).toFixed(0)}%
                </div>
                <div className="text-[10px] text-green-600 dark:text-green-400">完成率</div>
              </div>

              <div className="text-center p-2 bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 rounded-lg border border-blue-200 dark:border-blue-800">
                <div className="flex items-center justify-center mb-0.5">
                  <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="text-lg font-bold text-blue-700 dark:text-blue-300">
                  {parseFloat(String(creditScore.creator_ontime_rate || 0)).toFixed(0)}%
                </div>
                <div className="text-[10px] text-blue-600 dark:text-blue-400">按时率</div>
              </div>

              <div className="text-center p-2 bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-950 dark:to-amber-900 rounded-lg border border-amber-200 dark:border-amber-800">
                <div className="flex items-center justify-center mb-0.5">
                  <Award className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300">
                  {parseFloat(String(creditScore.creator_rating_rate || 0)).toFixed(0)}%
                </div>
                <div className="text-[10px] text-amber-600 dark:text-amber-400">好评率</div>
              </div>
            </div>

            {/* 任务统计 */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t">
              <div className="text-center">
                <div className="text-lg font-bold text-foreground">{creditScore.total_tasks_taken}</div>
                <div className="text-[10px] text-muted-foreground">接取任务</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-foreground">{creditScore.total_tasks_completed}</div>
                <div className="text-[10px] text-muted-foreground">完成任务</div>
              </div>
              <div className="text-center">
                <div className="text-lg font-bold text-foreground">{creditScore.creator_good_reviews}</div>
                <div className="text-[10px] text-muted-foreground">获得好评</div>
              </div>
            </div>
          </>
        ) : (
          <div className="text-center py-4 space-y-2">
            <div className="text-muted-foreground">
              <TrendingUp className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">暂无创作者数据</p>
              <p className="text-xs">接取并完成任务后将显示详细信用数据</p>
            </div>
          </div>
        )}

        {/* 更新时间 */}
        <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground pt-2 border-t">
          <Clock className="w-3 h-3" />
          <span>更新于 {new Date(creditScore.updated_at).toLocaleString('zh-CN', { 
            month: 'numeric', 
            day: 'numeric', 
            hour: '2-digit', 
            minute: '2-digit' 
          })}</span>
        </div>
      </CardContent>
    </Card>
  );
}
