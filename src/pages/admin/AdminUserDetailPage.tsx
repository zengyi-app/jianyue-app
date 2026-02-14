/**
 * 用户管理系统 - 详情页
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { UserFinancialDetail } from '@/components/admin/UserFinancialDetail';
import { AdminUserTaskSummary } from '@/components/admin/AdminUserTaskSummary';
import CreatorCreditCard from '@/components/credit/CreatorCreditCard';
import PublisherCreditCard from '@/components/credit/PublisherCreditCard';
import BadgeDisplay from '@/components/badge/BadgeDisplay';
import {
  getUserDetail,
  adjustUserCredit,
  sendUserWarning,
  restrictUser,
  revokeUserRestriction,
} from '@/db/admin';
import type { UserDetail } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertCircle,
  ArrowLeft,
  User,
  Briefcase,
  Star,
  ShieldAlert,
  MessageSquare,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

type ActionType = 'warning' | 'restrict' | 'credit' | null;

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [showActionDialog, setShowActionDialog] = useState(false);
  const [actionType, setActionType] = useState<ActionType>(null);
  const [actionReason, setActionReason] = useState('');
  const [restrictionType, setRestrictionType] = useState<string>('mute');
  const [durationHours, setDurationHours] = useState<number | undefined>(24);
  const [creditAdjustment, setCreditAdjustment] = useState<number>(0);
  const [creditRatingType, setCreditRatingType] = useState<'creator' | 'publisher'>('creator');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id) {
      loadUserDetail();
    }
  }, [id]);

  const loadUserDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await getUserDetail(id);
      setUser(data);
    } catch (error) {
      console.error('加载用户详情失败:', error);
      toast.error('加载用户详情失败');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async () => {
    if (!id || !user) return;

    if (!actionReason.trim()) {
      toast.error('请输入操作理由');
      return;
    }

    try {
      setSubmitting(true);

      if (actionType === 'warning') {
        await sendUserWarning(id, actionReason, 'general');
        toast.success('警告已发送');
      } else if (actionType === 'restrict') {
        await restrictUser(
          id,
          restrictionType as 'mute' | 'restrict_accept' | 'restrict_publish' | 'ban',
          actionReason,
          durationHours  // 直接传递，undefined表示永久限制
        );
        toast.success('限制已生效');
      } else if (actionType === 'credit') {
        await adjustUserCredit(id, creditAdjustment, actionReason, creditRatingType);
        toast.success('信用分已调整');
      }

      setShowActionDialog(false);
      setActionReason('');
      loadUserDetail(); // 重新加载数据
    } catch (error) {
      console.error('操作失败:', error);
      toast.error('操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeRestriction = async (restrictionId: string) => {
    try {
      await revokeUserRestriction(restrictionId, '管理员手动解除');
      toast.success('限制已解除');
      loadUserDetail();
    } catch (error) {
      console.error('解除限制失败:', error);
      toast.error('解除限制失败');
    }
  };

  const openActionDialog = (type: ActionType) => {
    setActionType(type);
    setActionReason('');
    setShowActionDialog(true);
  };

  const getRestrictionTypeText = (type: string) => {
    switch (type) {
      case 'mute':
        return '禁言';
      case 'restrict_accept':
        return '限制接单';
      case 'restrict_publish':
        return '限制发布';
      case 'ban':
        return '账户封禁';
      default:
        return type;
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

  if (!user) {
    return (
      <AdminLayout>
        <div className="text-center py-12">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">用户不存在</p>
          <Button className="mt-4" onClick={() => navigate('/admin/users')}>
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
          <Button variant="ghost" size="icon" onClick={() => navigate('/admin/users')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">{user.profile.nickname || '未设置昵称'}</h1>
            <p className="text-muted-foreground mt-2">用户ID: {user.profile.id.slice(0, 8)}...</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => openActionDialog('warning')}>
              <AlertTriangle className="w-4 h-4 mr-2" />
              发送警告
            </Button>
            <Button variant="outline" onClick={() => openActionDialog('restrict')}>
              <ShieldAlert className="w-4 h-4 mr-2" />
              功能限制
            </Button>
            <Button variant="outline" onClick={() => openActionDialog('credit')}>
              <Star className="w-4 h-4 mr-2" />
              调整信用分
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左侧：主要信息 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 基本档案 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" />
                  基本档案
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center">
                    {user.profile.avatar_url ? (
                      <img
                        src={user.profile.avatar_url}
                        alt={user.profile.nickname}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <User className="w-10 h-10 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-medium">{user.profile.nickname || '未设置昵称'}</h3>
                    <p className="text-muted-foreground">{user.profile.phone}</p>
                    {user.profile.bio && (
                      <p className="text-sm text-muted-foreground mt-1">{user.profile.bio}</p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>用户角色</Label>
                    <p className="mt-1">{user.profile.role}</p>
                  </div>
                  <div>
                    <Label>当前任务数</Label>
                    <p className="mt-1">{user.profile.current_tasks_count} 个</p>
                  </div>
                  <div>
                    <Label>额度点（总/已用/可用）</Label>
                    <p className="mt-1">
                      <Badge variant="outline" className="mr-1">
                        {(user.profile as any)?.credit_quota_points || 3}
                      </Badge>
                      /
                      <Badge variant="secondary" className="mx-1">
                        {(user.profile as any)?.quota_points_used || 0}
                      </Badge>
                      /
                      <Badge variant="default" className="ml-1">
                        {((user.profile as any)?.credit_quota_points || 3) - ((user.profile as any)?.quota_points_used || 0)}
                      </Badge>
                    </p>
                  </div>
                  <div>
                    <Label>注册时间</Label>
                    <p className="text-muted-foreground mt-1">
                      {new Date(user.profile.created_at).toLocaleString('zh-CN')}
                    </p>
                  </div>
                  <div>
                    <Label>最后更新</Label>
                    <p className="text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(user.profile.updated_at), {
                        addSuffix: true,
                        locale: zhCN,
                      })}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 财务数据 - 使用完整的财务详情组件 */}
            <UserFinancialDetail userId={user.profile.id} isAdminView={true} />

            {/* 任务总览 - 替换原有的作为发布者/作为创作者卡片 */}
            <AdminUserTaskSummary userId={user.profile.id} />

            {/* 纠纷记录 */}
            {user.disputes && user.disputes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5" />
                    纠纷记录
                  </CardTitle>
                  <CardDescription>最近10条纠纷记录</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {user.disputes.map((dispute) => (
                      <div key={dispute.id} className="p-3 border rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant={dispute.role === 'publisher' ? 'secondary' : 'outline'}>
                            {dispute.role === 'publisher' ? '发布者' : '创作者'}
                          </Badge>
                          <span className="text-sm text-muted-foreground">
                            {formatDistanceToNow(new Date(dispute.created_at), {
                              addSuffix: true,
                              locale: zhCN,
                            })}
                          </span>
                        </div>
                        <div className="text-sm">
                          <span className="text-muted-foreground">类型: </span>
                          {getDisputeTypeText(dispute.dispute_type)}
                        </div>
                        <div className="text-sm">
                          <span className="text-muted-foreground">金额: </span>
                          <span className="font-medium">¥{dispute.amount}</span>
                        </div>
                        <div className="text-sm">
                          <span className="text-muted-foreground">状态: </span>
                          {dispute.status}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* 右侧：信用和限制信息 */}
          <div className="space-y-6">
            {/* 信用信息 - 使用完整的信用卡片组件 */}
            <CreatorCreditCard userId={user.profile.id} />
            <PublisherCreditCard userId={user.profile.id} />
            
            {/* 徽章信息 */}
            <BadgeDisplay userId={user.profile.id} />

            {/* 活跃限制 */}
            {user.active_restrictions && user.active_restrictions.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-destructive" />
                    活跃限制
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {user.active_restrictions.map((restriction) => (
                      <div key={restriction.id} className="p-3 border border-destructive rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant="destructive">
                            {getRestrictionTypeText(restriction.restriction_type)}
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRevokeRestriction(restriction.id)}
                          >
                            解除
                          </Button>
                        </div>
                        <div className="text-sm text-muted-foreground mb-1">
                          {restriction.reason}
                        </div>
                        {restriction.expires_at && (
                          <div className="text-sm text-muted-foreground">
                            过期时间:{' '}
                            {formatDistanceToNow(new Date(restriction.expires_at), {
                              addSuffix: true,
                              locale: zhCN,
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 最近评价 */}
            {user.recent_reviews && user.recent_reviews.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="w-5 h-5" />
                    最近评价
                  </CardTitle>
                  <CardDescription>最近10条评价记录</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {user.recent_reviews.map((review) => (
                      <div key={review.id} className="p-3 border rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant={review.role === 'given' ? 'secondary' : 'outline'}>
                            {review.role === 'given' ? '给出的评价' : '收到的评价'}
                          </Badge>
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                            <span className="font-medium">{review.rating}</span>
                          </div>
                        </div>
                        {review.comment && (
                          <p className="text-sm text-muted-foreground">{review.comment}</p>
                        )}
                        <div className="text-xs text-muted-foreground mt-1">
                          {formatDistanceToNow(new Date(review.created_at), {
                            addSuffix: true,
                            locale: zhCN,
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* 操作对话框 */}
      <Dialog open={showActionDialog} onOpenChange={setShowActionDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {actionType === 'warning' && '发送警告'}
              {actionType === 'restrict' && '功能限制'}
              {actionType === 'credit' && '调整信用分'}
            </DialogTitle>
            <DialogDescription>
              {actionType === 'warning' && '向用户发送系统警告通知'}
              {actionType === 'restrict' && '限制用户的特定功能'}
              {actionType === 'credit' && '调整用户的信用评分'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* 限制类型选择 */}
            {actionType === 'restrict' && (
              <>
                <div>
                  <Label>限制类型 *</Label>
                  <Select value={restrictionType} onValueChange={setRestrictionType}>
                    <SelectTrigger className="mt-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mute">禁言</SelectItem>
                      <SelectItem value="restrict_accept">限制接单</SelectItem>
                      <SelectItem value="restrict_publish">限制发布</SelectItem>
                      <SelectItem value="ban">账户封禁</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>限制时长（小时）</Label>
                  <Input
                    type="number"
                    value={durationHours || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setDurationHours(undefined);
                      } else {
                        const num = Number(val);
                        if (num > 0) {
                          setDurationHours(num);
                        }
                      }
                    }}
                    min={1}
                    max={8760}
                    placeholder="留空表示永久限制"
                    className="mt-2"
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    留空表示永久限制，最长8760小时（1年）
                  </p>
                </div>
              </>
            )}

            {/* 信用分调整 */}
            {actionType === 'credit' && (
              <div className="space-y-4">
                <div>
                  <Label>评分类型</Label>
                  <Select
                    value={creditRatingType}
                    onValueChange={(v) => setCreditRatingType(v as 'creator' | 'publisher')}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="选择评分类型" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="creator">创作者评分</SelectItem>
                      <SelectItem value="publisher">发布者评分</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>调整分数（整数）</Label>
                  <div className="mt-2 space-y-2">
                    <div className="flex items-center gap-4">
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.max(-100, v - 1))}
                      >
                        -1
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.max(-100, v - 5))}
                      >
                        -5
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.max(-100, v - 10))}
                      >
                        -10
                      </Button>
                      <Input
                        type="number"
                        value={creditAdjustment}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 0;
                          setCreditAdjustment(Math.max(-100, Math.min(100, val)));
                        }}
                        className="w-24 text-center"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.min(100, v + 10))}
                      >
                        +10
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.min(100, v + 5))}
                      >
                        +5
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => setCreditAdjustment((v) => Math.min(100, v + 1))}
                      >
                        +1
                      </Button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      调整范围：-100 到 +100 分（直接作用于100分制信用分）
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 操作理由 */}
            <div>
              <Label>操作理由 *</Label>
              <Textarea
                placeholder="请详细说明操作理由..."
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                rows={4}
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowActionDialog(false)}>
              取消
            </Button>
            <Button onClick={handleAction} disabled={submitting}>
              {submitting ? '提交中...' : '确认'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
