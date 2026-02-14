import { useEffect, useState } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { getQuotaRules } from '@/db/api';
import { supabase } from '@/db/supabase';
import type { QuotaRule } from '@/types/types';
import { Settings, Save, RefreshCw, TrendingUp, DollarSign } from 'lucide-react';
import { toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function AdminQuotaRulesPage() {
  const [rules, setRules] = useState<QuotaRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingRule, setEditingRule] = useState<QuotaRule | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  useEffect(() => {
    loadRules();
  }, []);

  const loadRules = async () => {
    setLoading(true);
    try {
      const data = await getQuotaRules();
      setRules(data || []);
    } catch (error) {
      console.error('加载额度规则失败:', error);
      toast.error('加载额度规则失败');
    } finally {
      setLoading(false);
    }
  };

  const handleEditRule = (rule: QuotaRule) => {
    setEditingRule({ ...rule });
    setEditDialogOpen(true);
  };

  const handleSaveRule = async () => {
    if (!editingRule) return;

    try {
      const { error } = await supabase
        .from('quota_rules')
        .update({
          min_value: editingRule.min_value,
          max_value: editingRule.max_value,
          points: editingRule.points,
          description: editingRule.description,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingRule.id);

      if (error) throw error;

      toast.success('规则更新成功');
      setEditDialogOpen(false);
      loadRules();
    } catch (error) {
      console.error('更新规则失败:', error);
      toast.error('更新规则失败');
    }
  };

  const creditQuotaRules = rules.filter(r => r.rule_type === 'credit_quota');
  const taskCostRules = rules.filter(r => r.rule_type === 'task_cost');

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">额度规则配置</h1>
            <p className="text-muted-foreground mt-2">
              动态调整信用分→额度点、任务金额→消耗点的映射规则
            </p>
          </div>
          <Button onClick={loadRules} variant="outline">
            <RefreshCw className="w-4 h-4 mr-2" />
            刷新
          </Button>
        </div>

        {/* 系统说明 */}
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              系统规则说明
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>• <strong>创作者信用分→额度点</strong>：根据用户的创作者信用分动态分配可用额度点，创作者信用分越高额度点越多</p>
            <p>• <strong>任务金额→消耗点</strong>：根据任务金额确定接单消耗的额度点，金额越高消耗越多</p>
            <p>• <strong>关键规则</strong>：额度点只限制创作者接单数量，不限制发布者发布任务；免费任务（0元）不消耗额度点</p>
            <p className="text-orange-600 font-semibold">⚠️ 修改规则后立即生效，请谨慎操作</p>
          </CardContent>
        </Card>

        {/* 信用分→额度点规则 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-500" />
              创作者信用分 → 额度点规则
            </CardTitle>
            <CardDescription>
              根据用户的创作者信用分动态分配可用额度点
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>信用分区间</TableHead>
                  <TableHead>分配额度点</TableHead>
                  <TableHead>说明</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {creditQuotaRules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell className="font-medium">
                      {rule.min_value} - {rule.max_value || '∞'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="default" className="text-lg">
                        {rule.points} 点
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {rule.description}
                    </TableCell>
                    <TableCell>
                      {rule.is_active ? (
                        <Badge variant="default" className="bg-green-500">激活</Badge>
                      ) : (
                        <Badge variant="secondary">禁用</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditRule(rule)}
                      >
                        编辑
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* 任务金额→消耗点规则 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-green-500" />
              任务金额 → 消耗点规则
            </CardTitle>
            <CardDescription>
              根据任务金额确定接单消耗的额度点
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>任务金额区间</TableHead>
                  <TableHead>消耗额度点</TableHead>
                  <TableHead>说明</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {taskCostRules.map((rule) => (
                  <TableRow key={rule.id}>
                    <TableCell className="font-medium">
                      ¥{rule.min_value} - {rule.max_value ? `¥${rule.max_value}` : '∞'}
                    </TableCell>
                    <TableCell>
                      <Badge 
                        variant="default" 
                        className={`text-lg ${rule.points === 0 ? 'bg-green-500' : ''}`}
                      >
                        {rule.points} 点
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {rule.description}
                    </TableCell>
                    <TableCell>
                      {rule.is_active ? (
                        <Badge variant="default" className="bg-green-500">激活</Badge>
                      ) : (
                        <Badge variant="secondary">禁用</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleEditRule(rule)}
                      >
                        编辑
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* 编辑规则对话框 */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>编辑额度规则</DialogTitle>
              <DialogDescription>
                修改规则后立即生效，请谨慎操作
              </DialogDescription>
            </DialogHeader>
            {editingRule && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>最小值</Label>
                    <Input
                      type="number"
                      value={editingRule.min_value}
                      onChange={(e) => setEditingRule({
                        ...editingRule,
                        min_value: parseFloat(e.target.value)
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>最大值（留空表示无上限）</Label>
                    <Input
                      type="number"
                      value={editingRule.max_value || ''}
                      onChange={(e) => setEditingRule({
                        ...editingRule,
                        max_value: e.target.value ? parseFloat(e.target.value) : null
                      })}
                      placeholder="无上限"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>分配/消耗点数</Label>
                  <Input
                    type="number"
                    value={editingRule.points}
                    onChange={(e) => setEditingRule({
                      ...editingRule,
                      points: parseInt(e.target.value)
                    })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>说明</Label>
                  <Input
                    value={editingRule.description || ''}
                    onChange={(e) => setEditingRule({
                      ...editingRule,
                      description: e.target.value
                    })}
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSaveRule}>
                <Save className="w-4 h-4 mr-2" />
                保存
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
