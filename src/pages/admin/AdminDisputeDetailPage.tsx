/**
 * 纠纷仲裁中心 - 详情页
 * 升级为"任务纠纷指挥中心"，整合任务聊天和时间线
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import TaskChatEmbed from '@/components/admin/TaskChatEmbed';
import TaskTimeline from '@/components/admin/TaskTimeline';
import { useAdminAuth } from '@/contexts/AdminAuthContext';
import { getDisputeDetail, addDisputeMessage, resolveDispute, markDisputeInvalid } from '@/db/admin';
import type { DisputeDetail } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  ArrowLeft,
  User,
  Briefcase,
  MessageSquare,
  Gavel,
  FileText,
  Clock,
  DollarSign,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

type DecisionType = 'support_publisher' | 'support_creator' | 'custom_split';

export default function AdminDisputeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { adminUser } = useAdminAuth();
  const [dispute, setDispute] = useState<DisputeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDecisionDialog, setShowDecisionDialog] = useState(false);
  const [decisionType, setDecisionType] = useState<DecisionType>('support_publisher');
  const [decisionReason, setDecisionReason] = useState('');
  const [splitRatio, setSplitRatio] = useState([50]); // 发布者获得的百分比
  const [publisherCreditAdjustment, setPublisherCreditAdjustment] = useState(0); // 发布者信用分调整
  const [creatorCreditAdjustment, setCreatorCreditAdjustment] = useState(0); // 创作者信用分调整
  const [submitting, setSubmitting] = useState(false);
  const [messageContent, setMessageContent] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showInvalidDialog, setShowInvalidDialog] = useState(false);
  const [invalidReason, setInvalidReason] = useState('');
  const [markingInvalid, setMarkingInvalid] = useState(false);

  useEffect(() => {
    if (id) {
      loadDisputeDetail();
    }
  }, [id]);

  const loadDisputeDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await getDisputeDetail(id);
      setDispute(data);
    } catch (error) {
      console.error('加载纠纷详情失败:', error);
      toast.error('加载纠纷详情失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (recipient: 'publisher' | 'creator' | 'both') => {
    if (!messageContent.trim() || !id) {
      toast.error('请输入消息内容');
      return;
    }

    try {
      setSendingMessage(true);
      await addDisputeMessage(id, messageContent, recipient);
      toast.success('消息已发送');
      setMessageContent('');
      loadDisputeDetail(); // 重新加载以显示新消息
    } catch (error) {
      console.error('发送消息失败:', error);
      toast.error('发送消息失败');
    } finally {
      setSendingMessage(false);
    }
  };

  const handleResolveDispute = async () => {
    if (!id || !dispute) return;

    // 验证裁决理由
    if (decisionReason.trim().length < 50) {
      toast.error('裁决理由不少于50字');
      return;
    }

    try {
      setSubmitting(true);

      // 计算分账金额
      let publisherAmount = 0;
      let creatorAmount = 0;

      if (decisionType === 'support_publisher') {
        publisherAmount = dispute.amount;
        creatorAmount = 0;
      } else if (decisionType === 'support_creator') {
        publisherAmount = 0;
        creatorAmount = dispute.amount;
      } else {
        // 自定义分账
        publisherAmount = (dispute.amount * splitRatio[0]) / 100;
        creatorAmount = dispute.amount - publisherAmount;
      }

      await resolveDispute(
        id,
        decisionType === 'support_publisher'
          ? 'refund_publisher'
          : decisionType === 'support_creator'
          ? 'pay_creator'
          : 'custom_split',
        decisionReason,
        publisherAmount,
        creatorAmount,
        publisherCreditAdjustment,
        creatorCreditAdjustment
      );

      toast.success('纠纷已裁决');
      setShowDecisionDialog(false);
      navigate('/admin/disputes');
    } catch (error: any) {
      console.error('裁决失败:', error);
      // 显示详细错误信息
      const errorMessage = error?.message || '裁决失败';
      toast.error(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkInvalid = async () => {
    if (!id) return;

    if (!invalidReason.trim()) {
      toast.error('请填写标记为无效的原因');
      return;
    }

    try {
      setMarkingInvalid(true);
      await markDisputeInvalid(id, invalidReason);
      toast.success('已标记为无效');
      setShowInvalidDialog(false);
      navigate('/admin/disputes');
    } catch (error: any) {
      console.error('标记失败:', error);
      const errorMessage = error?.message || '标记失败';
      toast.error(errorMessage);
    } finally {
      setMarkingInvalid(false);
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return '待受理';
      case 'in_communication':
        return '沟通中';
      case 'awaiting_decision':
        return '待裁决';
      case 'resolved':
        return '已处理';
      case 'closed':
        return '已关闭';
      case 'cancelled':
        return '已撤销';
      default:
        return status;
    }
  };

  const getDisputeTypeText = (type: string) => {
    switch (type) {
      case 'quality_issue':
        return '质量问题';
      case 'delivery_delay':
        return '交付延迟';
      case 'requirement_mismatch':
        return '需求不匹配';
      case 'communication_issue':
        return '沟通问题';
      case 'other':
        return '其他';
      default:
        return type;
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

  if (!dispute) {
    return (
      <AdminLayout>
        <div className="text-center py-12">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">纠纷不存在</p>
          <Button className="mt-4" onClick={() => navigate('/admin/disputes')}>
            返回列表
          </Button>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/admin/disputes')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">纠纷详情</h1>
            <p className="text-muted-foreground mt-2">
              纠纷ID: {dispute.id.slice(0, 8)}... · {getStatusText(dispute.status)}
            </p>
          </div>
          <div className="flex gap-2">
            {dispute.status !== 'resolved' && dispute.status !== 'closed' && dispute.status !== 'cancelled' && (
              <>
                <Button variant="outline" onClick={() => setShowInvalidDialog(true)}>
                  标记为无效
                </Button>
                <Button onClick={() => setShowDecisionDialog(true)}>
                  <Gavel className="w-4 h-4 mr-2" />
                  进行裁决
                </Button>
              </>
            )}
            {dispute.status === 'cancelled' && (
              <Badge variant="secondary" className="text-base px-4 py-2">
                该仲裁已撤销
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左侧：主要信息 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 任务信息 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5" />
                  任务信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>任务编号</Label>
                  <p className="mt-1 font-mono text-sm text-muted-foreground">
                    {dispute.task_number || dispute.task_id}
                  </p>
                </div>
                <div>
                  <Label>任务标题</Label>
                  <p className="text-lg font-medium mt-1">{dispute.task_title}</p>
                </div>
                <div>
                  <Label>任务描述</Label>
                  <p className="text-muted-foreground mt-1">{dispute.task_description}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>任务金额</Label>
                    <p className="text-lg font-bold text-primary mt-1">¥{dispute.amount}</p>
                  </div>
                  <div>
                    <Label>任务状态</Label>
                    <p className="mt-1">{dispute.task_status}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 纠纷信息 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="w-5 h-5" />
                  纠纷信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>纠纷类型</Label>
                  <p className="mt-1">{getDisputeTypeText(dispute.dispute_type)}</p>
                </div>
                <div>
                  <Label>发起方</Label>
                  <p className="mt-1">{dispute.initiated_by === 'publisher' ? '发布者' : '创作者'}</p>
                </div>
                <div>
                  <Label>纠纷描述</Label>
                  <p className="text-muted-foreground mt-1">{dispute.description}</p>
                </div>
                <div>
                  <Label>创建时间</Label>
                  <p className="text-muted-foreground mt-1">
                    {new Date(dispute.created_at).toLocaleString('zh-CN')} (
                    {formatDistanceToNow(new Date(dispute.created_at), {
                      addSuffix: true,
                      locale: zhCN,
                    })}
                    )
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 任务追踪时间线 */}
            <TaskTimeline taskId={dispute.task_id} />

            {/* 任务专属聊天（三方沟通） */}
            {adminUser && (
              <TaskChatEmbed
                taskId={dispute.task_id}
                adminId={adminUser.user_id}
                publisherId={dispute.publisher_id}
                creatorId={dispute.creator_id}
                publisherName={dispute.publisher_name}
                creatorName={dispute.creator_name}
              />
            )}
          </div>

          {/* 右侧：用户信息 */}
          <div className="space-y-6">
            {/* 发布者信息 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" />
                  发布者信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>账号</Label>
                  <p className="mt-1 font-medium">{dispute.publisher_phone}</p>
                </div>
                {dispute.publisher_name && (
                  <div>
                    <Label>昵称</Label>
                    <p className="mt-1 text-muted-foreground">{dispute.publisher_name}</p>
                  </div>
                )}
                <div>
                  <Label>发布者信用分</Label>
                  <p className="mt-1 font-bold text-primary">{dispute.publisher_credit_score || 0}</p>
                </div>
                <div>
                  <Label>发布任务总数</Label>
                  <p className="mt-1">{dispute.publisher_total_tasks || 0} 个</p>
                </div>
                <div>
                  <Label>发布者完成率</Label>
                  <p className="mt-1">{dispute.publisher_completion_rate?.toFixed(1) || '0.0'}%</p>
                </div>
              </CardContent>
            </Card>

            {/* 创作者信息 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" />
                  创作者信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>账号</Label>
                  <p className="mt-1 font-medium">{dispute.creator_phone}</p>
                </div>
                {dispute.creator_name && (
                  <div>
                    <Label>昵称</Label>
                    <p className="mt-1 text-muted-foreground">{dispute.creator_name}</p>
                  </div>
                )}
                <div>
                  <Label>创作者信用分</Label>
                  <p className="mt-1 font-bold text-primary">{dispute.creator_credit_score || 0}</p>
                </div>
                <div>
                  <Label>接单总数 / 完成单数</Label>
                  <p className="mt-1">{dispute.creator_total_tasks || 0} 个已完成</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>完成率</Label>
                    <p className="mt-1">{dispute.creator_completion_rate?.toFixed(1) || '0.0'}%</p>
                  </div>
                  <div>
                    <Label>按时率</Label>
                    <p className="mt-1">{dispute.creator_ontime_rate?.toFixed(1) || '0.0'}%</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 裁决信息（如果已裁决） */}
            {dispute.resolution && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Gavel className="w-5 h-5" />
                    裁决结果
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label>裁决类型</Label>
                    <p className="mt-1">{dispute.resolution.decision}</p>
                  </div>
                  <div>
                    <Label>裁决理由</Label>
                    <p className="text-muted-foreground mt-1">{dispute.resolution.reason}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>发布者获得</Label>
                      <p className="text-lg font-bold mt-1">
                        ¥{dispute.resolution.publisher_amount}
                      </p>
                    </div>
                    <div>
                      <Label>创作者获得</Label>
                      <p className="text-lg font-bold mt-1">
                        ¥{dispute.resolution.creator_amount}
                      </p>
                    </div>
                  </div>
                  <div>
                    <Label>裁决时间</Label>
                    <p className="text-muted-foreground mt-1">
                      {new Date(dispute.resolution.resolved_at).toLocaleString('zh-CN')}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* 裁决对话框 */}
      <Dialog open={showDecisionDialog} onOpenChange={setShowDecisionDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>纠纷裁决</DialogTitle>
            <DialogDescription>请仔细审查纠纷信息后做出公正裁决</DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* 裁决选项 */}
            <div>
              <Label>裁决选项 *</Label>
              <div className="grid grid-cols-1 gap-3 mt-2">
                <button
                  className={`p-4 border rounded-lg text-left transition-colors ${
                    decisionType === 'support_publisher'
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:bg-muted'
                  }`}
                  onClick={() => setDecisionType('support_publisher')}
                >
                  <div className="font-medium">支持发布者</div>
                  <div className="text-sm text-muted-foreground">全额退款给发布者</div>
                </button>
                <button
                  className={`p-4 border rounded-lg text-left transition-colors ${
                    decisionType === 'support_creator'
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:bg-muted'
                  }`}
                  onClick={() => setDecisionType('support_creator')}
                >
                  <div className="font-medium">支持创作者</div>
                  <div className="text-sm text-muted-foreground">全额支付给创作者</div>
                </button>
                <button
                  className={`p-4 border rounded-lg text-left transition-colors ${
                    decisionType === 'custom_split'
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:bg-muted'
                  }`}
                  onClick={() => setDecisionType('custom_split')}
                >
                  <div className="font-medium">折中方案</div>
                  <div className="text-sm text-muted-foreground">自定义分账比例</div>
                </button>
              </div>
            </div>

            {/* 自定义分账比例 */}
            {decisionType === 'custom_split' && (
              <div>
                <Label>分账比例</Label>
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm">发布者获得</span>
                    <span className="text-lg font-bold">{splitRatio[0]}%</span>
                  </div>
                  <Slider
                    value={splitRatio}
                    onValueChange={setSplitRatio}
                    min={0}
                    max={100}
                    step={5}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-sm">创作者获得</span>
                    <span className="text-lg font-bold">{100 - splitRatio[0]}%</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="p-3 bg-muted rounded-lg">
                      <div className="text-sm text-muted-foreground">发布者</div>
                      <div className="text-xl font-bold">
                        ¥{((dispute.amount * splitRatio[0]) / 100).toFixed(2)}
                      </div>
                    </div>
                    <div className="p-3 bg-muted rounded-lg">
                      <div className="text-sm text-muted-foreground">创作者</div>
                      <div className="text-xl font-bold">
                        ¥{(dispute.amount - (dispute.amount * splitRatio[0]) / 100).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 裁决理由 */}
            <div>
              <Label>裁决理由 * (不少于50字)</Label>
              <Textarea
                placeholder="请详细说明裁决理由，包括依据的证据和考虑的因素..."
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                rows={6}
                className="mt-2"
              />
              <p className="text-sm text-muted-foreground mt-1">
                已输入 {decisionReason.length} 字
              </p>
            </div>

            {/* 信用分调整 */}
            <div>
              <Label>信用分调整 (可选)</Label>
              <div className="mt-4 space-y-4">
                {/* 发布者信用分调整 */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">发布者信用分</Label>
                  <div className="flex items-center gap-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPublisherCreditAdjustment(Math.max(-50, publisherCreditAdjustment - 5))}
                    >
                      -5
                    </Button>
                    <span className="flex-1 text-center font-medium">
                      {publisherCreditAdjustment > 0 ? '+' : ''}
                      {publisherCreditAdjustment} 分
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPublisherCreditAdjustment(Math.min(50, publisherCreditAdjustment + 5))}
                    >
                      +5
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    对发布者 {dispute.publisher_name || dispute.publisher_phone} 的信用分进行调整（-50 到 +50）
                  </p>
                </div>

                {/* 创作者信用分调整 */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">创作者信用分</Label>
                  <div className="flex items-center gap-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCreatorCreditAdjustment(Math.max(-50, creatorCreditAdjustment - 5))}
                    >
                      -5
                    </Button>
                    <span className="flex-1 text-center font-medium">
                      {creatorCreditAdjustment > 0 ? '+' : ''}
                      {creatorCreditAdjustment} 分
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCreatorCreditAdjustment(Math.min(50, creatorCreditAdjustment + 5))}
                    >
                      +5
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    对创作者 {dispute.creator_name || dispute.creator_phone} 的信用分进行调整（-50 到 +50）
                  </p>
                </div>

                <div className="bg-muted/50 p-3 rounded-md">
                  <p className="text-sm text-muted-foreground">
                    💡 提示：可以根据双方在纠纷中的责任程度，分别调整信用分。正数表示奖励，负数表示惩罚。
                  </p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDecisionDialog(false)}>
              取消
            </Button>
            <Button onClick={handleResolveDispute} disabled={submitting}>
              {submitting ? '提交中...' : '确认裁决'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 标记为无效对话框 */}
      <Dialog open={showInvalidDialog} onOpenChange={setShowInvalidDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>标记为无效</DialogTitle>
            <DialogDescription>
              将此仲裁标记为无效，不影响资金，仅关闭工单
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="invalid-reason">标记原因 *</Label>
              <Textarea
                id="invalid-reason"
                placeholder="请说明标记为无效的原因，例如：双方已自行和解并完成任务"
                value={invalidReason}
                onChange={(e) => setInvalidReason(e.target.value)}
                rows={4}
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowInvalidDialog(false)}>
              取消
            </Button>
            <Button onClick={handleMarkInvalid} disabled={markingInvalid} variant="destructive">
              {markingInvalid ? '提交中...' : '确认标记'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
