/**
 * 管理员仪表盘页面
 */
import { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { getDashboardStats, getUserGrowthTrend, getTaskTrend, getTopCreators, getFinancialOverviewStats } from '@/db/admin';
import type { DashboardStats, TrendData, TopCreator, FinancialOverviewStats } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Users, 
  Briefcase, 
  CheckCircle, 
  AlertCircle, 
  FileText, 
  TrendingUp,
  Wallet,
  DollarSign,
  Lock,
  TrendingDown,
  Coins
} from 'lucide-react';
import { toast } from 'sonner';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [financialStats, setFinancialStats] = useState<FinancialOverviewStats | null>(null);
  const [userTrend, setUserTrend] = useState<TrendData[]>([]);
  const [taskTrend, setTaskTrend] = useState<TrendData[]>([]);
  const [topCreators, setTopCreators] = useState<TopCreator[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [statsData, financialData, userTrendData, taskTrendData, creatorsData] = await Promise.all([
        getDashboardStats(),
        getFinancialOverviewStats(),
        getUserGrowthTrend(7),
        getTaskTrend(7),
        getTopCreators('credit_score', 10),
      ]);

      setStats(statsData);
      setFinancialStats(financialData);
      setUserTrend(userTrendData);
      setTaskTrend(taskTrendData);
      setTopCreators(creatorsData);
    } catch (error) {
      console.error('加载仪表盘数据失败:', error);
      toast.error('加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-4">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground">加载中...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 欢迎卡片 */}
        <Card>
          <CardHeader>
            <CardTitle>欢迎回来，管理员</CardTitle>
            <CardDescription>
              这是剪约视频任务平台的管理后台，您可以在这里管理用户、任务、纠纷等。
            </CardDescription>
          </CardHeader>
        </Card>

        {/* 今日数据卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">今日新任务</CardTitle>
              <Briefcase className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.today.new_tasks || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">
                今日新发布的任务数量
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">今日完成</CardTitle>
              <CheckCircle className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.today.completed_tasks || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">
                今日完成的任务数量
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">今日新用户</CardTitle>
              <Users className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.today.new_users || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">
                今日新注册的用户数量
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">待处理纠纷</CardTitle>
              <AlertCircle className="w-4 h-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">
                {stats?.today.pending_disputes || 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                需要处理的纠纷数量
              </p>
            </CardContent>
          </Card>
        </div>

        {/* 资金总览模块 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="w-5 h-5" />
              资金总览
            </CardTitle>
            <CardDescription>
              平台资金管理与统计
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {/* 总在管资金 */}
              <div className="space-y-2 p-4 rounded-lg bg-primary/5 border border-primary/20">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <DollarSign className="w-4 h-4" />
                  <span>总在管资金</span>
                </div>
                <div className="text-2xl font-bold text-primary">
                  ¥{financialStats?.total_managed_funds.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  用户余额 + 担保 + 提现冻结
                </p>
              </div>

              {/* 用户可用资金 */}
              <div className="space-y-2 p-4 rounded-lg bg-green-500/5 border border-green-500/20">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Wallet className="w-4 h-4" />
                  <span>用户可用资金</span>
                </div>
                <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                  ¥{financialStats?.user_available_balance.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  所有用户余额总和
                </p>
              </div>

              {/* 任务担保资金 */}
              <div className="space-y-2 p-4 rounded-lg bg-orange-500/5 border border-orange-500/20">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="w-4 h-4" />
                  <span>任务担保资金</span>
                </div>
                <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                  ¥{financialStats?.task_escrow_amount.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  进行中任务冻结金额
                </p>
              </div>

              {/* 提现冻结资金 */}
              <div className="space-y-2 p-4 rounded-lg bg-red-500/5 border border-red-500/20">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <TrendingDown className="w-4 h-4" />
                  <span>提现冻结资金</span>
                </div>
                <div className="text-2xl font-bold text-red-600 dark:text-red-400">
                  ¥{financialStats?.withdrawal_frozen_amount.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  待审核/审核通过/打款中
                </p>
              </div>

              {/* 平台累计佣金 */}
              <div className="space-y-2 p-4 rounded-lg bg-purple-500/5 border border-purple-500/20">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Coins className="w-4 h-4" />
                  <span>平台累计佣金</span>
                </div>
                <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                  ¥{financialStats?.platform_commission.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  任务结算佣金总和
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 统计数据 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                用户统计
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">总用户数</span>
                <span className="text-2xl font-bold">{stats?.users.total_users || 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">高信用创作者（≥80分）</span>
                <span className="text-2xl font-bold text-primary">
                  {stats?.users.high_credit_creators || 0}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Briefcase className="w-5 h-5" />
                任务统计
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">总任务数</span>
                <span className="text-2xl font-bold">{stats?.tasks.total_tasks || 0}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">进行中任务</span>
                <span className="text-2xl font-bold text-primary">
                  {stats?.tasks.active_tasks || 0}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">已完成任务</span>
                <span className="text-2xl font-bold text-green-600">
                  {stats?.tasks.completed_tasks || 0}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 高质量创作者 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              高质量创作者 TOP 10
            </CardTitle>
            <CardDescription>按信用分排序</CardDescription>
          </CardHeader>
          <CardContent>
            {topCreators.length > 0 ? (
              <div className="space-y-3">
                {topCreators.map((creator, index) => (
                  <div
                    key={creator.user_id}
                    className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary">
                        {index + 1}
                      </div>
                      <div>
                        <p className="font-medium">{creator.nickname}</p>
                        <p className="text-xs text-muted-foreground">
                          完成 {creator.completed_tasks} 个任务 · 完成率 {creator.completion_rate}%
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-primary">{creator.credit_score}分</p>
                      <p className="text-xs text-muted-foreground">信用分（100分制）</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">暂无数据</p>
            )}
          </CardContent>
        </Card>

        {/* 待审核内容 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              待处理事项
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between items-center p-3 rounded-lg bg-muted/50">
              <span className="text-muted-foreground">待审核内容</span>
              <span className="text-xl font-bold">{stats?.today.pending_reviews || 0}</span>
            </div>
            <div className="flex justify-between items-center p-3 rounded-lg bg-destructive/10">
              <span className="text-destructive font-medium">待处理纠纷</span>
              <span className="text-xl font-bold text-destructive">
                {stats?.today.pending_disputes || 0}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 功能提示 */}
        <Card>
          <CardHeader>
            <CardTitle>系统说明</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>✅ 管理员登录系统已完成（手机验证码登录）</p>
            <p>✅ 仪表盘数据统计已完成</p>
            <p>⏳ 纠纷仲裁中心开发中...</p>
            <p>⏳ 用户管理系统开发中...</p>
            <p>⏳ 内容审核系统开发中...</p>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
