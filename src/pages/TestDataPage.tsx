// 测试数据生成页面（仅用于开发测试）
import { useState } from 'react';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Database, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';

export default function TestDataPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleGenerateData = async () => {
    if (!confirm('⚠️ 警告：此操作将清空所有历史数据并生成测试数据，是否继续？')) {
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      toast.info('开始生成测试数据，请稍候...');

      const { data, error } = await supabase.functions.invoke('generate-test-data', {
        body: {},
      });

      if (error) throw error;

      setResult(data);
      
      if (data.success) {
        toast.success('测试数据生成成功！');
      } else {
        toast.error('测试数据生成失败');
      }
    } catch (error: any) {
      console.error('生成测试数据失败:', error);
      toast.error('生成测试数据失败');
      setResult({ success: false, error: error?.message || '未知错误' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="p-4 max-w-4xl mx-auto space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="w-5 h-5" />
              测试数据生成工具
            </CardTitle>
            <CardDescription>
              用于开发测试：清空历史数据并生成随机任务数据
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertTriangle className="w-4 h-4" />
              <AlertDescription>
                <strong>警告：</strong>此操作将执行以下步骤：
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>清空所有任务、申请、通知数据</li>
                  <li>清空所有信用分和徽章数据</li>
                  <li>重置所有用户状态（回到初始80分）</li>
                  <li>生成20个随机任务</li>
                  <li>模拟任务流程（申请、匹配、完成、评价）</li>
                  <li>自动计算信用分和徽章经验值</li>
                </ul>
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <h3 className="text-sm font-medium">生成的测试数据包括：</h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• 20个随机任务（涵盖企业、电商、短视频、百元、免费专区）</li>
                <li>• 随机预算（根据专区类型）</li>
                <li>• 随机申请者（3-8人）</li>
                <li>• 随机评分（1-5星，70%为4-5星）</li>
                <li>• 自动触发信用分计算</li>
                <li>• 自动触发徽章经验值累加</li>
              </ul>
            </div>

            <Button
              onClick={handleGenerateData}
              disabled={loading}
              className="w-full"
              size="lg"
            >
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {loading ? '生成中...' : '开始生成测试数据'}
            </Button>

            {result && (
              <Alert variant={result.success ? 'default' : 'destructive'}>
                {result.success ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <AlertDescription>
                  {result.success ? (
                    <div className="space-y-2">
                      <p className="font-medium">✅ {result.message}</p>
                      {result.stats && (
                        <div className="text-sm">
                          <p>用户数: {result.stats.users}</p>
                          <p>任务数: {result.stats.tasks}</p>
                        </div>
                      )}
                      <p className="text-sm mt-2">
                        💡 现在可以查看个人主页、任务列表等页面，查看信用分和徽章系统的效果。
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="font-medium">❌ 生成失败</p>
                      <p className="text-sm mt-1">{result.error}</p>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">使用说明</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>1. 点击"开始生成测试数据"按钮</p>
            <p>2. 确认警告提示</p>
            <p>3. 等待数据生成完成（约10-30秒）</p>
            <p>4. 查看个人主页，查看信用分和徽章变化</p>
            <p>5. 查看任务列表，查看已完成的任务</p>
            <p>6. 查看通知，查看徽章升级通知</p>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
