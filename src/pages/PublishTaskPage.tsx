import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createTask, uploadVideo, checkFreeZoneWeeklyLimit } from '@/db/api';
import { getUserAccount, taskPaymentDeposit, virtualRecharge } from '@/db/payment';
import { toast } from 'sonner';
import { ArrowLeft, Upload, X, Plus, AlertCircle } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getAllZones, getZoneConfig, validateBudgetForZone } from '@/config/zones';
import RechargeDialog from '@/components/task/RechargeDialog';
import SmsVerificationDialog from '@/components/task/SmsVerificationDialog';
import { yuanToFen, fenToYuan, compareMoney, formatMoney } from '@/utils/money';
import type { ZoneType } from '@/types/types';

// 支付验证阈值（单位：元）
const SMS_VERIFICATION_THRESHOLD = 200;

export default function PublishTaskPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  // 从URL参数获取预选专区
  const preselectedZone = searchParams.get('zone') as ZoneType | null;
  const [selectedZone, setSelectedZone] = useState<ZoneType | null>(preselectedZone);
  const zones = getAllZones();
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    budget: '',
    target_length: '', // 目标时长（通用必填字段）
    reference_links: [''],
  });
  
  // 报名时长（小时），默认48小时
  const [applicationDurationHours, setApplicationDurationHours] = useState<number>(48);
  
  // 自定义时长状态
  const [isCustomDuration, setIsCustomDuration] = useState(false);
  const [customDurationValue, setCustomDurationValue] = useState('1');
  const [customDurationUnit, setCustomDurationUnit] = useState<'秒' | '分钟'>('分钟');
  
  // 专区额外字段数据
  const [extraFieldsData, setExtraFieldsData] = useState<Record<string, string>>({});
  
  // 免费专区发布限制状态
  const [freeZoneLimit, setFreeZoneLimit] = useState<{
    can_publish: boolean;
    published_count: number;
    weekly_limit: number;
  } | null>(null);
  const [checkingLimit, setCheckingLimit] = useState(false);
  
  const [referenceVideos, setReferenceVideos] = useState<File[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [expectedCompletionHours, setExpectedCompletionHours] = useState<number | null>(48); // 默认48小时
  const [customHours, setCustomHours] = useState('');

  // 充值弹窗状态
  const [showRechargeDialog, setShowRechargeDialog] = useState(false);
  const [currentBalance, setCurrentBalance] = useState(0);
  const [pendingPublish, setPendingPublish] = useState(false); // 标记是否在等待充值后发布
  const [skipSmsVerification, setSkipSmsVerification] = useState(false); // 标记是否跳过短信验证（充值后自动发布）

  // 短信验证弹窗状态
  const [showSmsDialog, setShowSmsDialog] = useState(false);
  const [smsVerified, setSmsVerified] = useState(false); // 标记是否已通过短信验证

  // 根据选中的专区更新预算范围提示
  const currentZoneConfig = selectedZone ? getZoneConfig(selectedZone) : null;

  // 监听专区变化，自动处理免费专区预算和检查发布限制
  useEffect(() => {
    if (selectedZone === 'free') {
      setFormData(prev => ({ ...prev, budget: '0' }));
      
      // 检查免费专区发布限制
      if (user) {
        setCheckingLimit(true);
        checkFreeZoneWeeklyLimit(user.id)
          .then((result) => {
            setFreeZoneLimit(result);
            if (!result.can_publish) {
              toast.error(`您本周在免费专区已发布 ${result.published_count} 条任务，已达到每周 ${result.weekly_limit} 条的上限`);
            }
          })
          .catch((error) => {
            console.error('检查免费专区发布限制失败:', error);
            toast.error('检查发布限制失败，请稍后重试');
          })
          .finally(() => {
            setCheckingLimit(false);
          });
      }
    } else {
      // 非免费专区，重置限制状态
      setFreeZoneLimit(null);
    }
  }, [selectedZone, user]);

  // 常用标签推荐
  const suggestedTags = ['短视频', '企业宣传片', '生活VLOG', '口播视频', '产品介绍', '教程视频', '剪辑混剪', '动画制作'];

  // 约定完成时间选项
  const completionTimeOptions = [
    { label: '24小时', hours: 24 },
    { label: '48小时', hours: 48 },
    { label: '1周', hours: 168 },
    { label: '2周', hours: 336 },
  ];

  // 添加标签
  const handleAddTag = () => {
    const trimmedTag = tagInput.trim();
    if (!trimmedTag) {
      toast.error('请输入标签内容');
      return;
    }
    if (tags.length >= 5) {
      toast.error('最多只能添加5个标签');
      return;
    }
    if (tags.includes(trimmedTag)) {
      toast.error('标签已存在');
      return;
    }
    setTags([...tags, trimmedTag]);
    setTagInput('');
  };

  // 删除标签
  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(tag => tag !== tagToRemove));
  };

  // 快速添加推荐标签
  const handleAddSuggestedTag = (tag: string) => {
    if (tags.length >= 5) {
      toast.error('最多只能添加5个标签');
      return;
    }
    if (tags.includes(tag)) {
      toast.error('标签已存在');
      return;
    }
    setTags([...tags, tag]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) return;

    // 验证专区选择
    if (!selectedZone) {
      toast.error('请选择任务专区');
      return;
    }

    // 验证免费专区发布限制
    if (selectedZone === 'free') {
      if (!freeZoneLimit) {
        toast.error('正在检查发布限制，请稍后重试');
        return;
      }
      if (!freeZoneLimit.can_publish) {
        toast.error(`您本周在免费专区已发布 ${freeZoneLimit.published_count} 条任务，已达到每周 ${freeZoneLimit.weekly_limit} 条的上限`);
        return;
      }
    }

    // 验证基础必填项（不包括目标时长，目标时长单独验证）
    if (!formData.title || !formData.description || !formData.budget) {
      toast.error('请填写所有必填项');
      return;
    }

    // 验证报名时长
    if (!applicationDurationHours || applicationDurationHours < 1 || applicationDurationHours > 168) {
      toast.error('报名时长必须在1~168小时之间');
      return;
    }

    // 验证目标时长
    // 免费专区固定为45秒以内，不需要用户选择
    if (selectedZone !== 'free' && !isCustomDuration && !formData.target_length) {
      toast.error('请选择目标时长');
      return;
    }

    if (isCustomDuration && (!customDurationValue || parseInt(customDurationValue) <= 0)) {
      toast.error('请输入有效的自定义时长');
      return;
    }

    // 验证约定完成时间必填
    if (!expectedCompletionHours || expectedCompletionHours <= 0) {
      toast.error('请选择约定完成时间');
      return;
    }

    // 验证预算是否符合专区要求
    const budget = parseFloat(formData.budget);
    if (!validateBudgetForZone(budget, selectedZone)) {
      const config = getZoneConfig(selectedZone);
      const budgetHint = config.budgetRange.max >= 999999
        ? `¥${config.budgetRange.min}起`
        : `¥${config.budgetRange.min}-¥${config.budgetRange.max}`;
      toast.error(
        `预算不符合${config.name}要求（${budgetHint}）`
      );
      return;
    }

    // 验证专区额外必填字段
    if (currentZoneConfig?.extraFields) {
      for (const field of currentZoneConfig.extraFields) {
        if (field.required && !extraFieldsData[field.name]) {
          toast.error(`请填写${field.label}`);
          return;
        }
      }
    }

    if (referenceVideos.length > 3) {
      toast.error('最多上传3个参考视频');
      return;
    }

    // 验证参考视频文件大小（50MB限制 - 匹配 Supabase 免费版限制）
    const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB
    for (const video of referenceVideos) {
      if (video.size > MAX_VIDEO_SIZE) {
        const sizeMB = (video.size / (1024 * 1024)).toFixed(2);
        toast.error(`参考视频"${video.name}"过大（${sizeMB}MB），单个视频不能超过50MB。建议使用参考链接功能添加大文件视频链接。`);
        return;
      }
    }

    // 对于付费任务，先检查余额
    if (budget > 0) {
      let accountBalance = 0;
      try {
        const account = await getUserAccount(user.id);
        accountBalance = account.balance;
        setCurrentBalance(accountBalance);
        
        // 使用整数（分）进行比较，避免浮点数精度问题
        const budgetFen = yuanToFen(budget);
        const balanceFen = yuanToFen(accountBalance);
        
        if (compareMoney(balanceFen, budgetFen) < 0) {
          // 余额不足，弹出充值窗口
          setShowRechargeDialog(true);
          return;
        }
      } catch (error) {
        console.error('获取账户信息失败:', error);
        toast.error('获取账户信息失败，请重试');
        return;
      }

      // 余额充足，检查是否需要短信验证
      // 安全规则：任务金额 >= 200元 且 用户余额 >= 200元 时，必须进行短信验证
      // 条件：
      // 1. 任务金额 >= 200元
      // 2. 用户当前余额 >= 200元（使用 accountBalance 而不是状态变量 currentBalance，避免异步问题）
      // 3. 未验证过
      const needSmsVerification = 
        budget >= SMS_VERIFICATION_THRESHOLD && 
        accountBalance >= SMS_VERIFICATION_THRESHOLD && 
        !smsVerified;
      
      if (needSmsVerification) {
        // 需要短信验证
        setShowSmsDialog(true);
        return;
      }
    }

    // 余额充足且已验证（或无需验证），继续发布流程
    await executePublish();
  };

  // 执行实际的发布逻辑
  const executePublish = async () => {
    if (!user || !selectedZone) return;

    const budget = parseFloat(formData.budget);

    setLoading(true);
    try {
      // 上传参考视频
      const videoUrls: string[] = [];
      for (let i = 0; i < referenceVideos.length; i++) {
        const file = referenceVideos[i];
        setUploadProgress(((i + 1) / referenceVideos.length) * 100);
        
        try {
          const url = await uploadVideo(file, user.id);
          videoUrls.push(url);
        } catch (uploadError: any) {
          console.error('视频上传失败:', uploadError);
          
          // 解析错误信息
          let errorMessage = '视频上传失败';
          if (uploadError?.message) {
            if (uploadError.message.includes('exceeded the maximum allowed size')) {
              const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
              errorMessage = `视频"${file.name}"上传失败：文件过大（${sizeMB}MB），单个视频不能超过50MB。建议使用参考链接功能添加大文件视频链接（如抖音、B站等平台链接）。`;
            } else if (uploadError.message.includes('Invalid MIME type')) {
              errorMessage = `视频"${file.name}"上传失败：不支持的文件格式`;
            } else {
              errorMessage = `视频"${file.name}"上传失败：${uploadError.message}`;
            }
          }
          
          toast.error(errorMessage);
          setLoading(false);
          setUploadProgress(0);
          return;
        }
      }

      // 计算目标时长秒数
      let targetLengthSeconds: number;
      let targetLengthText: string;
      
      // 免费专区固定时长为45秒以内
      if (selectedZone === 'free') {
        targetLengthSeconds = 45;
        targetLengthText = '45秒以内';
      } else if (isCustomDuration) {
        // 自定义时长
        const value = parseInt(customDurationValue);
        if (isNaN(value) || value <= 0) {
          toast.error('请输入有效的时长数值');
          return;
        }
        targetLengthSeconds = customDurationUnit === '秒' ? value : value * 60;
        
        // 验证范围：1秒 - 86400秒（24小时）
        if (targetLengthSeconds < 1 || targetLengthSeconds > 86400) {
          toast.error('时长范围应在 1秒 - 24小时 之间');
          return;
        }
        targetLengthText = '自定义';
      } else {
        // 预设选项，转换为秒数
        const lengthMap: Record<string, number> = {
          '30秒以内': 30,
          '1-2分钟': 90,
          '2-5分钟': 210,
          '5-10分钟': 450,
          '10分钟以上': 600,
        };
        targetLengthSeconds = lengthMap[formData.target_length] || 60;
        targetLengthText = formData.target_length;
      }

      // 创建任务
      // 计算绝对截止时间：当前时间 + 报名时长（小时）
      const deadlineDate = new Date();
      deadlineDate.setHours(deadlineDate.getHours() + applicationDurationHours);
      
      const newTask = await createTask({
        publisher_id: user.id,
        title: formData.title,
        description: formData.description,
        budget: budget,
        deadline: deadlineDate.toISOString(),
        expected_completion_hours: expectedCompletionHours!, // 必填，使用非空断言
        target_length: targetLengthText, // 目标时长文本（用于显示）
        target_length_seconds: targetLengthSeconds, // 目标时长秒数（用于计算）
        reference_videos: videoUrls,
        reference_links: formData.reference_links.filter(link => link.trim()),
        tags: tags,
        zone_type: selectedZone,
        extra_fields: extraFieldsData, // 添加专区特有字段数据
        max_applications: 15,
        publisher_confirmed: false,
        creator_confirmed: false,
      });

      // 任务创建成功后，根据预算决定是否需要支付
      if (budget > 0) {
        // 付费任务：进行支付并冻结资金
        try {
          await taskPaymentDeposit(newTask.id, user.id, budget);
          toast.success(`任务发布成功！已从您的账户扣除 ${formatMoney(yuanToFen(budget))} 并冻结在担保账户中`);
        } catch (paymentError: any) {
          console.error('支付失败:', paymentError);
          // 支付失败，需要删除已创建的任务或标记为未支付
          toast.error(`支付失败：${paymentError.message || '未知错误'}，任务已创建但未支付`);
        }
      } else {
        // 免费任务：无需支付，直接提示成功
        toast.success('免费任务发布成功！');
      }

      navigate('/my-tasks');
    } catch (error) {
      console.error('发布任务失败:', error);
      toast.error('发布任务失败');
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    
    // 检查文件大小（50MB限制 - 匹配 Supabase 免费版限制）
    const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB
    const oversizedFiles = files.filter(file => file.size > MAX_VIDEO_SIZE);
    if (oversizedFiles.length > 0) {
      const fileNames = oversizedFiles.map(f => {
        const sizeMB = (f.size / (1024 * 1024)).toFixed(2);
        return `${f.name}（${sizeMB}MB）`;
      }).join('、');
      toast.error(`以下视频文件过大，单个视频不能超过50MB：${fileNames}。建议使用参考链接功能添加大文件视频链接。`);
      return;
    }

    if (referenceVideos.length + files.length > 3) {
      toast.error('最多上传3个参考视频');
      return;
    }

    setReferenceVideos([...referenceVideos, ...files]);
  };

  const removeVideo = (index: number) => {
    setReferenceVideos(referenceVideos.filter((_, i) => i !== index));
  };

  const addLinkField = () => {
    if (formData.reference_links.length < 3) {
      setFormData({
        ...formData,
        reference_links: [...formData.reference_links, ''],
      });
    }
  };

  const updateLink = (index: number, value: string) => {
    const newLinks = [...formData.reference_links];
    newLinks[index] = value;
    setFormData({ ...formData, reference_links: newLinks });
  };

  const removeLink = (index: number) => {
    setFormData({
      ...formData,
      reference_links: formData.reference_links.filter((_, i) => i !== index),
    });
  };

  // 处理充值
  const handleRecharge = async (amount: number) => {
    if (!user) return;
    await virtualRecharge(user.id, amount);
    // 更新余额
    const account = await getUserAccount(user.id);
    setCurrentBalance(account.balance);
  };

  // 充值成功后自动继续发布
  const handleRechargeSuccess = async () => {
    if (!user) return;
    
    setPendingPublish(true);
    
    // 获取充值后的余额
    const account = await getUserAccount(user.id);
    const newBalance = account.balance;
    
    // 安全逻辑：只有当充值前余额 < 200元时，才跳过短信验证
    // 如果充值前余额 >= 200元，说明用户本来就有足够的钱，充值后仍需验证
    const shouldSkipSms = currentBalance < SMS_VERIFICATION_THRESHOLD;
    setSkipSmsVerification(shouldSkipSms);
    
    // 更新余额（用于后续显示）
    const oldBalance = currentBalance;
    setCurrentBalance(newBalance);
    
    // 延迟一下，让用户看到充值成功的提示
    setTimeout(async () => {
      // 重新触发提交逻辑，会自动检查是否需要短信验证
      const budget = parseFloat(formData.budget);
      
      // 检查是否需要短信验证
      // 条件：任务金额 >= 200 && 充值前余额 >= 200 && 未验证过
      // 注意：这里使用 oldBalance（充值前的余额），而不是状态变量 currentBalance
      const needSmsVerification = 
        budget >= SMS_VERIFICATION_THRESHOLD && 
        oldBalance >= SMS_VERIFICATION_THRESHOLD && 
        !smsVerified;
      
      if (needSmsVerification) {
        // 需要短信验证，弹出验证窗口
        setShowSmsDialog(true);
        setPendingPublish(false);
      } else {
        // 不需要验证，直接发布
        await executePublish();
        setPendingPublish(false);
        setSkipSmsVerification(false); // 重置跳过标识
      }
    }, 500);
  };

  // 短信验证成功后自动继续发布
  const handleSmsVerifySuccess = async () => {
    setSmsVerified(true);
    // 延迟一下，让用户看到验证成功的提示
    setTimeout(async () => {
      await executePublish();
      // 发布完成后重置验证状态
      setSmsVerified(false);
    }, 500);
  };

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-2xl font-bold">发布任务</h1>
        </div>

        {/* 表单 */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>选择专区</CardTitle>
              <CardDescription>选择任务所属的专区，不同专区有不同的要求</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="zone">任务专区 *</Label>
                <Select
                  value={selectedZone || ''}
                  onValueChange={(value) => setSelectedZone(value as ZoneType)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="请选择任务专区" />
                  </SelectTrigger>
                  <SelectContent>
                    {zones.map((zone) => (
                      <SelectItem key={zone.id} value={zone.id}>
                        <div className="flex items-center gap-2">
                          <span>{zone.icon}</span>
                          <span>{zone.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 专区说明 */}
              {currentZoneConfig && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <div className="space-y-2">
                      <p className="font-medium">{currentZoneConfig.description}</p>
                      <p className="text-sm">
                        预算范围: 
                        {currentZoneConfig.budgetRange.max >= 999999
                          ? ` ¥${currentZoneConfig.budgetRange.min}起（无上限）`
                          : currentZoneConfig.budgetRange.max > 0
                          ? ` ¥${currentZoneConfig.budgetRange.min} - ¥${currentZoneConfig.budgetRange.max}`
                          : ' ¥0（免费）'}
                      </p>
                      {currentZoneConfig.tips && currentZoneConfig.tips.length > 0 && (
                        <div className="space-y-1">
                          {currentZoneConfig.tips.map((tip, index) => (
                            <p key={index} className="text-xs text-muted-foreground">
                              {tip}
                            </p>
                          ))}
                        </div>
                      )}
                      
                      {/* 免费专区发布限制提示 */}
                      {selectedZone === 'free' && freeZoneLimit && (
                        <div className="pt-2 border-t border-border">
                          <p className="text-sm font-medium text-primary">
                            📊 本周发布情况：已发布 {freeZoneLimit.published_count}/{freeZoneLimit.weekly_limit} 条任务
                          </p>
                          {!freeZoneLimit.can_publish && (
                            <p className="text-xs text-destructive mt-1">
                              ⚠️ 您本周在免费专区的发布次数已达上限，请下周再来
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>基本信息</CardTitle>
              <CardDescription>填写任务的基本信息</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">任务标题 *</Label>
                <Input
                  id="title"
                  placeholder="例如：制作一个产品宣传视频"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">任务描述 *</Label>
                <Textarea
                  id="description"
                  placeholder="详细描述你的需求，包括视频风格、时长、内容要求等"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={5}
                  required
                />
              </div>

              {/* 专区额外字段 */}
              {currentZoneConfig?.extraFields && currentZoneConfig.extraFields.length > 0 && (
                <>
                  {currentZoneConfig.extraFields.map((field) => (
                    <div key={field.name} className="space-y-2">
                      <Label htmlFor={field.name}>
                        {field.label} {field.required && '*'}
                      </Label>
                      {field.type === 'text' && (
                        <Input
                          id={field.name}
                          placeholder={field.placeholder}
                          value={extraFieldsData[field.name] || ''}
                          onChange={(e) =>
                            setExtraFieldsData({
                              ...extraFieldsData,
                              [field.name]: e.target.value,
                            })
                          }
                          required={field.required}
                        />
                      )}
                      {field.type === 'textarea' && (
                        <Textarea
                          id={field.name}
                          placeholder={field.placeholder}
                          value={extraFieldsData[field.name] || ''}
                          onChange={(e) =>
                            setExtraFieldsData({
                              ...extraFieldsData,
                              [field.name]: e.target.value,
                            })
                          }
                          rows={3}
                          required={field.required}
                        />
                      )}
                      {field.type === 'select' && field.options && (
                        <Select
                          value={extraFieldsData[field.name] || ''}
                          onValueChange={(value) =>
                            setExtraFieldsData({
                              ...extraFieldsData,
                              [field.name]: value,
                            })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={field.placeholder} />
                          </SelectTrigger>
                          <SelectContent>
                            {field.options.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  ))}
                </>
              )}

              {/* 任务类型标签 */}
              <div className="space-y-3">
                <Label>任务类型标签（最多5个）</Label>
                
                {/* 已添加的标签 */}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="pl-3 pr-1 py-1">
                        {tag}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4 ml-1 hover:bg-transparent"
                          onClick={() => handleRemoveTag(tag)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </Badge>
                    ))}
                  </div>
                )}

                {/* 添加标签输入 */}
                {tags.length < 5 && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="输入标签名称，如：短视频、企业宣传片"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      maxLength={10}
                    />
                    <Button type="button" variant="outline" onClick={handleAddTag}>
                      <Plus className="w-4 h-4 mr-1" />
                      添加
                    </Button>
                  </div>
                )}

                {/* 推荐标签 */}
                {tags.length < 5 && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">推荐标签：</p>
                    <div className="flex flex-wrap gap-2">
                      {suggestedTags
                        .filter(tag => !tags.includes(tag))
                        .map((tag) => (
                          <Badge
                            key={tag}
                            variant="outline"
                            className="cursor-pointer hover:bg-secondary"
                            onClick={() => handleAddSuggestedTag(tag)}
                          >
                            <Plus className="w-3 h-3 mr-1" />
                            {tag}
                          </Badge>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="budget">
                    预算（元）*
                    {selectedZone === 'free' && (
                      <span className="ml-2 text-xs text-muted-foreground">（免费专区固定为0）</span>
                    )}
                  </Label>
                  <Input
                    id="budget"
                    type="number"
                    placeholder="0"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    min="0"
                    step="0.01"
                    disabled={selectedZone === 'free'}
                    required
                  />
                </div>

                {/* 报名时长 */}
                <div className="space-y-2">
                  <Label htmlFor="application-duration">
                    报名时长（小时）*
                  </Label>
                  <div className="space-y-2">
                    <Input
                      id="application-duration"
                      type="number"
                      placeholder="48"
                      value={applicationDurationHours}
                      onChange={(e) => {
                        const value = parseInt(e.target.value);
                        if (isNaN(value)) {
                          setApplicationDurationHours(48);
                          return;
                        }
                        if (value < 1) {
                          toast.error('报名时长不能小于1小时');
                          setApplicationDurationHours(1);
                          return;
                        }
                        if (value > 168) {
                          toast.error('报名时长不能超过168小时（7天）');
                          setApplicationDurationHours(168);
                          return;
                        }
                        setApplicationDurationHours(value);
                      }}
                      min="1"
                      max="168"
                      step="1"
                      required
                    />
                    <p className="text-xs text-muted-foreground">
                      任务发布后，创作者可以在此时间内申请接取任务（1~168小时，默认48小时）
                    </p>
                    {applicationDurationHours > 0 && (
                      <p className="text-xs text-primary">
                        报名截止时间：{new Date(Date.now() + applicationDurationHours * 60 * 60 * 1000).toLocaleString('zh-CN', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 约定完成时间 */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label>约定完成时间 <span className="text-destructive">*</span></Label>
                  <p className="text-xs text-muted-foreground">
                    从任务匹配成功开始，创作者帮您完成视频任务所需的预期时间
                  </p>
                </div>

                {/* 快捷选项 */}
                <div className="flex flex-wrap gap-2">
                  {completionTimeOptions.map((option) => (
                    <Badge
                      key={option.hours}
                      variant={expectedCompletionHours === option.hours ? 'default' : 'outline'}
                      className="cursor-pointer hover:bg-secondary px-3 py-1.5"
                      onClick={() => {
                        setExpectedCompletionHours(option.hours);
                        setCustomHours('');
                      }}
                    >
                      {option.label}
                    </Badge>
                  ))}
                  <Badge
                    variant={expectedCompletionHours !== null && !completionTimeOptions.some(opt => opt.hours === expectedCompletionHours) ? 'default' : 'outline'}
                    className="cursor-pointer hover:bg-secondary px-3 py-1.5"
                    onClick={() => {
                      setExpectedCompletionHours(null);
                      setCustomHours('');
                    }}
                  >
                    自定义
                  </Badge>
                </div>

                {/* 自定义输入 */}
                {(expectedCompletionHours === null || !completionTimeOptions.some(opt => opt.hours === expectedCompletionHours)) && (
                  <div className="flex gap-2 items-end">
                    <div className="flex-1 space-y-2">
                      <Input
                        type="number"
                        placeholder="输入小时数"
                        value={customHours}
                        onChange={(e) => {
                          setCustomHours(e.target.value);
                          const hours = parseInt(e.target.value);
                          if (!isNaN(hours) && hours > 0) {
                            setExpectedCompletionHours(hours);
                          }
                        }}
                        min="1"
                      />
                    </div>
                    <span className="text-sm text-muted-foreground pb-2">小时</span>
                  </div>
                )}

                {/* 当前选择显示 */}
                {expectedCompletionHours && (
                  <div className="text-sm text-muted-foreground">
                    已选择：{expectedCompletionHours}小时
                    {expectedCompletionHours >= 24 && ` (约${Math.floor(expectedCompletionHours / 24)}天)`}
                  </div>
                )}
              </div>

              {/* 目标时长 */}
              <div className="space-y-2">
                <Label htmlFor="target_length">目标时长 *</Label>
                
                {/* 免费专区：固定时长，不可编辑 */}
                {selectedZone === 'free' ? (
                  <div className="flex items-center gap-2 p-3 bg-muted rounded-md border border-border">
                    <AlertCircle className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm font-medium">45秒以内</span>
                    <span className="text-xs text-muted-foreground ml-auto">（免费专区固定时长）</span>
                  </div>
                ) : (
                  <>
                    {/* 其他专区：可选择或自定义 */}
                    <Select
                      value={isCustomDuration ? 'custom' : formData.target_length}
                      onValueChange={(value) => {
                        if (value === 'custom') {
                          setIsCustomDuration(true);
                          setFormData({ ...formData, target_length: '' });
                        } else {
                          setIsCustomDuration(false);
                          setFormData({ ...formData, target_length: value });
                        }
                      }}
                      required
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="请选择视频目标时长" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="30秒以内">30秒以内</SelectItem>
                        <SelectItem value="1-2分钟">1-2分钟</SelectItem>
                        <SelectItem value="2-5分钟">2-5分钟</SelectItem>
                        <SelectItem value="5-10分钟">5-10分钟</SelectItem>
                        <SelectItem value="10分钟以上">10分钟以上</SelectItem>
                        <SelectItem value="custom">自定义</SelectItem>
                      </SelectContent>
                    </Select>
                    
                    {/* 自定义时长输入框 */}
                    {isCustomDuration && (
                      <div className="flex gap-2 mt-2">
                        <div className="flex-1">
                          <Input
                            type="number"
                            min="1"
                            max="86400"
                            value={customDurationValue}
                            onChange={(e) => setCustomDurationValue(e.target.value)}
                            placeholder="输入数值"
                            required
                          />
                        </div>
                        <Select
                          value={customDurationUnit}
                          onValueChange={(value) => setCustomDurationUnit(value as '秒' | '分钟')}
                        >
                          <SelectTrigger className="w-[100px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="秒">秒</SelectItem>
                            <SelectItem value="分钟">分钟</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    
                    {isCustomDuration && (
                      <p className="text-xs text-muted-foreground">
                        💡 提示：时长范围为 1秒 - 24小时（86400秒）
                      </p>
                    )}
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>参考资料</CardTitle>
              <CardDescription>上传参考视频或添加参考链接（最多3个）</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* 参考视频 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>参考视频（最多3个，每个≤50MB）</Label>
                  <span className="text-xs text-muted-foreground">
                    💡 大文件建议使用参考链接
                  </span>
                </div>
                <div className="space-y-2">
                  {referenceVideos.map((file, index) => (
                    <div key={index} className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                      <span className="flex-1 text-sm truncate">
                        {file.name}
                        <span className="text-xs text-muted-foreground ml-2">
                          ({(file.size / (1024 * 1024)).toFixed(2)}MB)
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeVideo(index)}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                  {referenceVideos.length < 3 && (
                    <div>
                      <Input
                        type="file"
                        accept="video/*"
                        onChange={handleVideoChange}
                        multiple
                        className="hidden"
                        id="video-upload"
                      />
                      <Label
                        htmlFor="video-upload"
                        className="flex items-center justify-center gap-2 p-4 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                      >
                        <Upload className="w-5 h-5" />
                        <span>点击上传视频</span>
                      </Label>
                    </div>
                  )}
                </div>
              </div>

              {/* 参考链接 */}
              <div className="space-y-2">
                <Label>参考链接</Label>
                <div className="space-y-2">
                  {formData.reference_links.map((link, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        placeholder="https://..."
                        value={link}
                        onChange={(e) => updateLink(index, e.target.value)}
                      />
                      {formData.reference_links.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeLink(index)}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {formData.reference_links.length < 3 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={addLinkField}
                      className="w-full"
                    >
                      添加链接
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {uploadProgress > 0 && uploadProgress < 100 && (
            <Card>
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>上传中...</span>
                    <span>{Math.round(uploadProgress)}%</span>
                  </div>
                  <Progress value={uploadProgress} />
                </div>
              </CardContent>
            </Card>
          )}

          <Button 
            type="submit" 
            className="w-full" 
            disabled={loading || checkingLimit || (selectedZone === 'free' && freeZoneLimit !== null && !freeZoneLimit.can_publish)}
          >
            {loading ? '发布中...' : checkingLimit ? '检查中...' : '发布任务'}
          </Button>
          
          {/* 免费专区发布限制提示 */}
          {selectedZone === 'free' && freeZoneLimit && !freeZoneLimit.can_publish && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                您本周在免费专区已发布 {freeZoneLimit.published_count} 条任务，已达到每周 {freeZoneLimit.weekly_limit} 条的上限。请下周再来发布新任务。
              </AlertDescription>
            </Alert>
          )}
        </form>

        {/* 充值弹窗 */}
        <RechargeDialog
          open={showRechargeDialog}
          onOpenChange={setShowRechargeDialog}
          currentBalance={currentBalance}
          requiredAmount={parseFloat(formData.budget) || 0}
          onRecharge={handleRecharge}
          onRechargeSuccess={handleRechargeSuccess}
        />

        {/* 短信验证弹窗 */}
        {user && (
          <SmsVerificationDialog
            open={showSmsDialog}
            onOpenChange={setShowSmsDialog}
            mobile={user.phone || ''}
            amount={parseFloat(formData.budget) || 0}
            onVerifySuccess={handleSmsVerifySuccess}
          />
        )}
      </div>
    </MainLayout>
  );
}
