import { supabase } from '@/db/supabase';
import type {
  Profile,
  ProfileWithCredit,
  CreditScore,
  Portfolio,
  Task,
  TaskApplication,
  TaskChat,
  Notification,
  TaskSubmission,
  TaskStatusHistory,
  SelectCreatorResult,
  TaskCancellationRequest,
  TaskArbitration,
  ReviewWithTask,
} from '@/types/types';

// ============ 用户相关 ============
export const getProfile = async (userId: string) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  
  if (error) throw error;
  return data as Profile | null;
};

// 获取用户信用分数据
export const getCreditScore = async (userId: string) => {
  const { data, error } = await supabase
    .from('credit_scores')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  
  if (error) throw error;
  return data as CreditScore | null;
};

// 获取用户完整信息（包含信用分）
export const getProfileWithCredit = async (userId: string) => {
  const [profile, creditScore] = await Promise.all([
    getProfile(userId),
    getCreditScore(userId)
  ]);
  
  if (!profile) return null;
  
  return {
    ...profile,
    credit_score: creditScore || undefined
  } as ProfileWithCredit;
};

export const updateProfile = async (userId: string, updates: Partial<Profile>) => {
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Profile;
};

// 更新用户统计数据
export const updateUserStats = async (userId: string) => {
  const { error } = await supabase.rpc('update_user_stats', { user_id: userId });
  if (error) throw error;
};

// ============ 作品集相关 ============
export const getPortfolios = async (userId: string) => {
  const { data, error } = await supabase
    .from('portfolios')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  return Array.isArray(data) ? data as Portfolio[] : [];
};

export const createPortfolio = async (portfolio: Omit<Portfolio, 'id' | 'created_at'>) => {
  // 开发阶段：不需要审核，作品直接可用（数据库默认is_approved=true）
  const { data, error } = await supabase
    .from('portfolios')
    .insert(portfolio)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Portfolio;
};

// 审核作品接口（预留供未来开发）
// 未来可以集成AI审核服务，详见 docs/AI审核集成指南.md
export const reviewPortfolio = async (portfolioId: string, isApproved: boolean) => {
  const { data, error } = await supabase
    .from('portfolios')
    .update({ is_approved: isApproved })
    .eq('id', portfolioId)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Portfolio;
};

export const deletePortfolio = async (portfolioId: string) => {
  const { error } = await supabase
    .from('portfolios')
    .delete()
    .eq('id', portfolioId);
  
  if (error) throw error;
};

// ============ 任务相关 ============
export const getTasks = async (filters?: { status?: string; limit?: number }) => {
  let query = supabase
    .from('tasks')
    .select(`
      *,
      publisher:profiles!tasks_publisher_id_fkey(*)
    `);
  
  if (filters?.status) {
    query = query.eq('status', filters.status);
  }
  
  query = query.order('created_at', { ascending: false });
  
  if (filters?.limit) {
    query = query.limit(filters.limit);
  }
  
  const { data, error } = await query;
  
  if (error) throw error;
  return Array.isArray(data) ? data as Task[] : [];
};

// 按专区查询任务
export const getTasksByZone = async (zoneType: string) => {
  const { data, error } = await supabase
    .from('tasks')
    .select(`
      *,
      publisher:profiles!tasks_publisher_id_fkey(*)
    `)
    .eq('zone_type', zoneType)
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  return Array.isArray(data) ? data as Task[] : [];
};

export const getTask = async (taskId: string) => {
  const { data, error } = await supabase
    .from('tasks')
    .select(`
      *,
      publisher:profiles!tasks_publisher_id_fkey(*),
      selected_creator:profiles!tasks_selected_creator_id_fkey(*)
    `)
    .eq('id', taskId)
    .maybeSingle();
  
  if (error) throw error;
  return data as Task | null;
};

export const createTask = async (task: Omit<Task, 'id' | 'created_at' | 'updated_at' | 'status' | 'applications_count'>) => {
  const { data, error } = await supabase
    .from('tasks')
    .insert(task)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Task;
};

export const updateTask = async (taskId: string, updates: Partial<Task>) => {
  const { data, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', taskId)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as Task;
};

// 确认任务（发布者或创作者）
export const confirmTask = async (taskId: string, role: 'publisher' | 'creator') => {
  // 先获取当前任务状态
  const { data: task, error: fetchError } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle();
  
  if (fetchError) throw fetchError;
  if (!task) throw new Error('任务不存在');

  // 【新增】仲裁状态检查
  if (task.status === 'disputed') {
    throw new Error('任务正在仲裁中，无法执行此操作');
  }

  // 验证权限
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('用户未登录');

  if (role === 'publisher' && task.publisher_id !== user.id) {
    throw new Error('您不是该任务的发布者');
  }
  if (role === 'creator' && task.selected_creator_id !== user.id) {
    throw new Error('您不是该任务的创作者');
  }

  // 更新确认状态
  const updates: Partial<Task> = role === 'publisher' 
    ? { publisher_confirmed: true }
    : { creator_confirmed: true };

  // 检查是否双方都确认了
  const bothConfirmed = role === 'publisher' 
    ? task.creator_confirmed 
    : task.publisher_confirmed;

  // 如果双方都确认，更新任务状态为已完成
  if (bothConfirmed) {
    updates.status = 'completed';
  }

  const { data, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', taskId)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  if (!data) throw new Error('更新任务失败');
  
  // 如果任务完成，释放创作者的额度
  if (bothConfirmed && task.selected_creator_id) {
    await supabase.rpc('decrement_creator_tasks_count', { creator_id: task.selected_creator_id });
    
    // 任务完成，自动结算支付
    try {
      // 动态导入payment模块以避免循环依赖
      const { taskPaymentSettle } = await import('./payment');
      await taskPaymentSettle(taskId, task.selected_creator_id);
      console.log('任务结算成功');
    } catch (paymentError) {
      console.error('任务结算失败:', paymentError);
      // 结算失败不影响任务完成状态，但需要记录错误
      // 可以后续手动处理
    }
    
    // 调用信用分更新函数 - 任务完成加分
    // 创作者完成任务加分
    await supabase.functions.invoke('update-credit-score', {
      body: {
        user_id: task.selected_creator_id,
        task_id: taskId,
        action_type: 'task_completed',
        task_weight: task.weight || 1.0,
        description: '完成任务',
      },
    });
    
    // 发布者完成任务加分（发布者也应该获得信用分）
    await supabase.functions.invoke('update-credit-score', {
      body: {
        user_id: task.publisher_id,
        task_id: taskId,
        action_type: 'task_completed',
        task_weight: task.weight || 1.0,
        description: '任务发布完成',
      },
    });

    // 调用徽章经验值更新函数 - 创作者获得徽章经验值
    if (task.zone_type) {
      await supabase.functions.invoke('update-badge-exp', {
        body: {
          user_id: task.selected_creator_id,
          task_id: taskId,
          zone_type: task.zone_type,
          task_weight: task.weight || 1.0,
        },
      });
    }
  }
  
  return data as Task;
};

export const getMyPublishedTasks = async (userId: string) => {
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('publisher_id', userId)
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  return Array.isArray(data) ? data as Task[] : [];
};

// ============ 任务申请相关 ============
export const getTaskApplications = async (taskId: string) => {
  const { data, error } = await supabase
    .from('task_applications')
    .select(`
      *,
      creator:profiles!task_applications_creator_id_fkey(*)
    `)
    .eq('task_id', taskId)
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  
  const applications = Array.isArray(data) ? data as TaskApplication[] : [];
  
  // 为每个申请加载其选择的作品集作品
  for (const app of applications) {
    if (app.portfolio_ids && app.portfolio_ids.length > 0) {
      const { data: portfolios } = await supabase
        .from('portfolios')
        .select('*')
        .in('id', app.portfolio_ids);
      
      app.portfolios = portfolios || [];
    }
  }
  
  return applications;
};

export const getMyApplications = async (userId: string) => {
  const { data, error } = await supabase
    .from('task_applications')
    .select(`
      *,
      task:tasks(*)
    `)
    .eq('creator_id', userId)
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  return Array.isArray(data) ? data as TaskApplication[] : [];
};

// 检查用户是否已经申请过某个任务
export const checkUserApplied = async (taskId: string, userId: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('task_applications')
    .select('id')
    .eq('task_id', taskId)
    .eq('creator_id', userId)
    .maybeSingle();
  
  if (error) throw error;
  return data !== null;
};

export const createApplication = async (application: Omit<TaskApplication, 'id' | 'created_at' | 'status'>) => {
  const { data, error } = await supabase
    .from('task_applications')
    .insert(application)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  
  // 更新任务申请数量
  await supabase.rpc('increment_applications_count', { task_id: application.task_id });
  
  // 增加创作者的当前任务数量（占用额度）
  await supabase.rpc('increment_creator_tasks_count', { creator_id: application.creator_id });
  
  return data as TaskApplication;
};

export const updateApplication = async (applicationId: string, updates: Partial<TaskApplication>) => {
  const { data, error } = await supabase
    .from('task_applications')
    .update(updates)
    .eq('id', applicationId)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as TaskApplication;
};

// 释放任务申请额度（拒绝申请时调用）
export const releaseApplicationQuota = async (taskId: string, creatorId: string) => {
  // 减少任务的申请数量
  const { error: taskError } = await supabase.rpc('decrement_applications_count', { task_id: taskId });
  if (taskError) throw taskError;
  
  // 减少创作者的当前任务数量
  const { error: creatorError } = await supabase.rpc('decrement_creator_tasks_count', { creator_id: creatorId });
  if (creatorError) throw creatorError;
};

// 取消申请（创作者主动取消）
export const cancelApplication = async (applicationId: string, taskId: string, creatorId: string) => {
  // 更新申请状态为已取消
  const { error: updateError } = await supabase
    .from('task_applications')
    .update({ status: 'cancelled' })
    .eq('id', applicationId);
  
  if (updateError) throw updateError;
  
  // 释放额度
  await releaseApplicationQuota(taskId, creatorId);
};

// 选择创作者（自动拒绝其他申请者并释放额度）
export const selectCreator = async (taskId: string, creatorId: string): Promise<SelectCreatorResult> => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('用户未登录');

  const { data, error } = await supabase.rpc('select_creator_and_reject_others', {
    p_task_id: taskId,
    p_creator_id: creatorId,
    p_publisher_id: user.id,
  });

  if (error) throw error;
  return data as SelectCreatorResult;
};

// 获取任务状态历史
export const getTaskStatusHistory = async (taskId: string): Promise<TaskStatusHistory[]> => {
  const { data, error } = await supabase
    .from('task_status_history')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return Array.isArray(data) ? data as TaskStatusHistory[] : [];
};

// 获取用户视角的任务状态
export const getTaskStatusForUser = (task: Task, userId: string, application?: TaskApplication): string => {
  const isPublisher = task.publisher_id === userId;
  const isSelectedCreator = task.selected_creator_id === userId;

  if (isPublisher) {
    // 发布者视角
    switch (task.status) {
      case 'published':
        return task.applications_count === 0 ? '待接取' : `申请中（${task.applications_count}/${task.max_applications}）`;
      case 'in_progress':
        return '进行中';
      case 'submitted':
        return '待验收';
      case 'completed':
      case 'arbitration_completed':
        return '已完成';
      case 'cancelled':
        return '已取消';
      default:
        return task.status;
    }
  }

  if (isSelectedCreator) {
    // 被选中的创作者视角
    switch (task.status) {
      case 'in_progress':
        return '进行中';
      case 'submitted':
        return '待验收';
      case 'completed':
      case 'arbitration_completed':
        return '已完成';
      case 'cancelled':
        return '已取消';
      default:
        return task.status;
    }
  }

  // 申请者视角
  if (application) {
    switch (application.status) {
      case 'pending':
        return '已申请';
      case 'accepted':
        return '进行中';
      case 'rejected':
        return '已拒绝';
      case 'cancelled':
        return '已取消';
      default:
        return application.status;
    }
  }

  // 未申请的创作者
  return task.status === 'published' ? '可申请' : '已关闭';
};

// ============ 聊天相关 ============
export const getTaskChats = async (taskId: string, userId: string) => {
  const { data, error } = await supabase
    .from('task_chats')
    .select(`
      *,
      sender:profiles!task_chats_sender_id_fkey(*)
    `)
    .eq('task_id', taskId)
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order('created_at', { ascending: true });
  
  if (error) throw error;
  return Array.isArray(data) ? data as TaskChat[] : [];
};

export const sendMessage = async (message: Omit<TaskChat, 'id' | 'created_at'>) => {
  const { data, error } = await supabase
    .from('task_chats')
    .insert(message)
    .select()
    .maybeSingle();
  
  if (error) throw error;
  return data as TaskChat;
};

// ============ 评价相关 ============
// 检查用户是否已对任务进行评价（新信用系统）
export const hasUserRatedTask = async (taskId: string, raterId: string) => {
  const { data, error } = await supabase
    .from('ratings')
    .select('id')
    .eq('task_id', taskId)
    .eq('rater_id', raterId)
    .maybeSingle();
  
  if (error) throw error;
  return !!data;
};

// ============ 通知相关 ============
export const getNotifications = async (userId: string, limit = 50) => {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  
  if (error) throw error;
  return Array.isArray(data) ? data as Notification[] : [];
};

export const getUnreadNotificationsCount = async (userId: string) => {
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  
  if (error) throw error;
  return count || 0;
};

export const markNotificationAsRead = async (notificationId: string) => {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
  
  if (error) throw error;
};

export const markAllNotificationsAsRead = async (userId: string) => {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  
  if (error) throw error;
};

export const createNotification = async (notification: Omit<Notification, 'id' | 'created_at' | 'is_read'>) => {
  // 检查当前 session
  const { data: { session } } = await supabase.auth.getSession();
  console.log('[API] createNotification - 当前 session:', session ? '存在' : '不存在');
  console.log('[API] createNotification - 用户ID:', session?.user?.id);
  console.log('[API] createNotification - 通知接收者:', notification.user_id);
  
  // 使用 RPC 函数创建通知，绕过 RLS 限制
  console.log('[API] createNotification - 使用 RPC 函数创建通知');
  const { data, error } = await supabase.rpc('create_notification', {
    p_user_id: notification.user_id,
    p_type: notification.type,
    p_title: notification.title,
    p_content: notification.content,
    p_related_type: notification.related_type || null,
    p_related_id: notification.related_id || null,
    p_metadata: notification.metadata || null,
  });
  
  if (error) {
    console.error('[API] createNotification - RPC 调用失败:', error);
    console.error('[API] createNotification - 错误代码:', error.code);
    console.error('[API] createNotification - 错误消息:', error.message);
    console.error('[API] createNotification - 错误详情:', error.details);
    throw error;
  }
  
  console.log('[API] createNotification - RPC 调用成功:', data?.id);
  return data as Notification;
};

// 批量创建通知
export const createNotifications = async (notifications: Omit<Notification, 'id' | 'created_at' | 'is_read'>[]) => {
  console.log('[API] createNotifications - 批量创建通知，数量:', notifications.length);
  
  // 使用 RPC 函数逐个创建通知
  const results: Notification[] = [];
  for (const notification of notifications) {
    try {
      const result = await createNotification(notification);
      if (result) {
        results.push(result);
      }
    } catch (error) {
      console.error('[API] createNotifications - 创建通知失败:', error);
      // 继续创建其他通知，不中断
    }
  }
  
  console.log('[API] createNotifications - 成功创建:', results.length, '/', notifications.length);
  return results;
};

// ============ 文件上传相关 ============
export const uploadVideo = async (file: File, userId: string) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}_${Date.now()}.${fileExt}`;
  const filePath = `${fileName}`;

  const { data, error } = await supabase.storage
    .from('app-8htwje2398u9_videos')
    .upload(filePath, file);

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('app-8htwje2398u9_videos')
    .getPublicUrl(filePath);

  return publicUrl;
};

export const uploadImage = async (file: File, userId: string) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}_${Date.now()}.${fileExt}`;
  const filePath = `${fileName}`;

  const { data, error } = await supabase.storage
    .from('app-8htwje2398u9_images')
    .upload(filePath, file);

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('app-8htwje2398u9_images')
    .getPublicUrl(filePath);

  return publicUrl;
};

// 上传聊天图片
export const uploadChatImage = async (file: File, userId: string) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}/${Date.now()}.${fileExt}`;
  const filePath = `${fileName}`;

  const { data, error } = await supabase.storage
    .from('app-8htwje2398u9_chat_media')
    .upload(filePath, file);

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('app-8htwje2398u9_chat_media')
    .getPublicUrl(filePath);

  return publicUrl;
};

// 上传聊天视频
export const uploadChatVideo = async (file: File, userId: string) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}/${Date.now()}.${fileExt}`;
  const filePath = `${fileName}`;

  const { data, error } = await supabase.storage
    .from('app-8htwje2398u9_chat_media')
    .upload(filePath, file);

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('app-8htwje2398u9_chat_media')
    .getPublicUrl(filePath);

  return publicUrl;
};

// ==================== 任务作品提交相关 ====================

// 上传作品文件（支持最大 1GB）
export const uploadSubmissionFile = async (file: File, userId: string, taskId: string) => {
  // 验证文件大小（1GB = 1073741824 bytes）
  const maxSize = 1073741824;
  if (file.size > maxSize) {
    throw new Error('文件大小超过 1GB 限制');
  }
  // 先获取当前任务状态，防止仲裁中提交
  const { data: task, error: taskError } = await supabase
    .from('tasks')
    .select('status')
    .eq('id', taskId)
    .single();
  
  if (taskError) throw taskError;
  if (task?.status === 'disputed') {
    throw new Error('任务正在仲裁中，无法上传作品');
  }


  // 验证文件类型
  const allowedTypes = [
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'video/x-msvideo',
    'video/mpeg',
    'video/x-matroska',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp'
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error('不支持的文件类型，请上传视频或图片文件');
  }

  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}/${taskId}/${Date.now()}.${fileExt}`;
  const filePath = `${fileName}`;

  const { data, error } = await supabase.storage
    .from('app-8htwje2398u9_task_submissions')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw error;

  const { data: { publicUrl } } = supabase.storage
    .from('app-8htwje2398u9_task_submissions')
    .getPublicUrl(filePath);

  return publicUrl;
};

// 获取任务的下一个提交版本号
export const getNextSubmissionVersion = async (taskId: string): Promise<number> => {
  const { data, error } = await supabase
    .from('task_submissions')
    .select('version')
    .eq('task_id', taskId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data ? data.version + 1 : 1;
};

// 创建任务作品提交
export const createSubmission = async (
  submission: Omit<TaskSubmission, 'id' | 'created_at' | 'reviewed_at' | 'version' | 'status'>
): Promise<TaskSubmission> => {
  // 先获取当前任务状态，防止仲裁中提交
  const { data: task, error: taskError } = await supabase
    .from('tasks')
    .select('status')
    .eq('id', submission.task_id)
    .single();
  
  if (taskError) throw taskError;
  if (task?.status === 'disputed') {
    throw new Error('任务正在仲裁中，无法提交作品');
  }

  // 自动计算版本号
  const nextVersion = await getNextSubmissionVersion(submission.task_id);
  
  const { data, error } = await supabase
    .from('task_submissions')
    .insert({
      ...submission,
      version: nextVersion,
      status: 'pending',
    })
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error('创建提交失败');
  return data as TaskSubmission;
};

// 获取任务的所有提交记录
export const getTaskSubmissions = async (taskId: string): Promise<TaskSubmission[]> => {
  const { data, error } = await supabase
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)
    .order('version', { ascending: false });

  if (error) throw error;
  return (data || []) as TaskSubmission[];
};

// 获取任务的最新提交记录
export const getLatestSubmission = async (taskId: string): Promise<TaskSubmission | null> => {
  const { data, error } = await supabase
    .from('task_submissions')
    .select('*')
    .eq('task_id', taskId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as TaskSubmission | null;
};

// 审核任务作品提交
export const reviewSubmission = async (
  submissionId: string,
  status: 'approved' | 'rejected',
  feedback?: string
): Promise<TaskSubmission> => {
  const { data, error } = await supabase
    .from('task_submissions')
    .update({
      status,
      feedback,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', submissionId)
    .select()
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error('审核提交失败');
  return data as TaskSubmission;
};

// ============ 任务取消申请相关 ============

// 创建取消申请
export const createCancellationRequest = async (params: {
  taskId: string;
  requesterId: string;
  responderId: string;
  reason: string;
}) => {
  const { data, error } = await supabase
    .from('task_cancellation_requests')
    .insert({
      task_id: params.taskId,
      requester_id: params.requesterId,
      responder_id: params.responderId,
      reason: params.reason,
      status: 'pending',
    })
    .select()
    .maybeSingle();

  if (error) throw error;
  
  // 手动获取关联数据
  if (data) {
    const [requester, responder, task] = await Promise.all([
      getProfile(data.requester_id),
      getProfile(data.responder_id),
      getTask(data.task_id),
    ]);
    
    return {
      ...data,
      requester,
      responder,
      task,
    } as TaskCancellationRequest;
  }
  
  return data as TaskCancellationRequest;
};

// 获取任务的取消申请
export const getTaskCancellationRequest = async (taskId: string) => {
  const { data, error } = await supabase
    .from('task_cancellation_requests')
    .select()
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .maybeSingle();

  if (error && error.code !== 'PGRST116') throw error;
  
  // 手动获取关联数据
  if (data) {
    const [requester, responder, task] = await Promise.all([
      getProfile(data.requester_id),
      getProfile(data.responder_id),
      getTask(data.task_id),
    ]);
    
    return {
      ...data,
      requester,
      responder,
      task,
    } as TaskCancellationRequest;
  }
  
  return null;
};

// 响应取消申请
export const respondToCancellationRequest = async (params: {
  requestId: string;
  approved: boolean;
  responderNote?: string;
}) => {
  const { data, error } = await supabase
    .from('task_cancellation_requests')
    .update({
      status: params.approved ? 'approved' : 'rejected',
      responder_note: params.responderNote,
      responded_at: new Date().toISOString(),
    })
    .eq('id', params.requestId)
    .select()
    .maybeSingle();

  if (error) throw error;
  
  // 手动获取关联数据
  if (data) {
    const [requester, responder, task] = await Promise.all([
      getProfile(data.requester_id),
      getProfile(data.responder_id),
      getTask(data.task_id),
    ]);
    
    return {
      ...data,
      requester,
      responder,
      task,
    } as TaskCancellationRequest;
  }
  
  return data as TaskCancellationRequest;
};

// 获取用户的取消申请列表
export const getUserCancellationRequests = async (userId: string) => {
  const { data, error } = await supabase
    .from('task_cancellation_requests')
    .select()
    .or(`requester_id.eq.${userId},responder_id.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (error) throw error;
  
  // 手动获取关联数据
  if (data && data.length > 0) {
    const requests = await Promise.all(
      data.map(async (item) => {
        const [requester, responder, task] = await Promise.all([
          getProfile(item.requester_id),
          getProfile(item.responder_id),
          getTask(item.task_id),
        ]);
        
        return {
          ...item,
          requester,
          responder,
          task,
        };
      })
    );
    
    return requests as TaskCancellationRequest[];
  }
  
  return (data || []) as TaskCancellationRequest[];
};

// ============ 任务仲裁相关（保留接口）============

// 创建仲裁申请
export const createArbitrationRequest = async (params: {
  taskId: string;
  applicantId: string;
  cancellationRequestId?: string;
  reason: string;
  evidence?: string;
}) => {
  const { data, error } = await supabase
    .from('task_arbitrations')
    .insert({
      task_id: params.taskId,
      applicant_id: params.applicantId,
      cancellation_request_id: params.cancellationRequestId,
      reason: params.reason,
      evidence: params.evidence,
      status: 'pending',
    })
    .select()
    .maybeSingle();

  if (error) throw error;
  
  // 手动获取关联数据
  if (data) {
    const [applicant, task] = await Promise.all([
      getProfile(data.applicant_id),
      getTask(data.task_id),
    ]);
    
    return {
      ...data,
      applicant,
      task,
    } as TaskArbitration;
  }
  
  return data as TaskArbitration;
};

// 获取任务的仲裁申请
export const getTaskArbitration = async (taskId: string) => {
  const { data, error } = await supabase
    .from('task_arbitrations')
    .select()
    .eq('task_id', taskId)
    .order('created_at', { ascending: false })
    .maybeSingle();

  if (error && error.code !== 'PGRST116') throw error;
  
  // 手动获取关联数据
  if (data) {
    const [applicant, task] = await Promise.all([
      getProfile(data.applicant_id),
      getTask(data.task_id),
    ]);
    
    return {
      ...data,
      applicant,
      task,
    } as TaskArbitration;
  }
  
  return null;
};

/**
 * 获取用户收到的评价记录
 * @param userId 用户ID
 * @returns 评价记录列表（按时间倒序）
 */
export const getUserReviews = async (userId: string): Promise<ReviewWithTask[]> => {
  // 第一步：获取评价记录
  const { data: ratings, error } = await supabase
    .from('ratings')
    .select('*')
    .eq('ratee_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('获取评价记录失败:', error);
    throw error;
  }

  if (!ratings || ratings.length === 0) {
    return [];
  }

  // 第二步：获取评价者信息和任务信息
  const raterIds = [...new Set(ratings.map(r => r.rater_id))];
  const taskIds = [...new Set(ratings.map(r => r.task_id))];

  const [ratersData, tasksData] = await Promise.all([
    supabase.from('profiles').select('id, nickname, phone, avatar_url').in('id', raterIds),
    supabase.from('tasks').select('id, title, zone_type, created_at').in('id', taskIds),
  ]);

  // 创建映射表
  const ratersMap = new Map(ratersData.data?.map(r => [r.id, r]) || []);
  const tasksMap = new Map(tasksData.data?.map(t => [t.id, t]) || []);

  // 组合数据
  return ratings.map(rating => ({
    ...rating,
    rater: ratersMap.get(rating.rater_id),
    task: tasksMap.get(rating.task_id),
  })) as ReviewWithTask[];
};

/**
 * 获取用户在特定专区的评价记录
 * @param userId 用户ID
 * @param zoneType 专区类型
 * @returns 该专区的评价记录列表
 */
export const getUserReviewsByZone = async (
  userId: string,
  zoneType: string
): Promise<ReviewWithTask[]> => {
  // 第一步：获取该专区的所有任务ID
  const { data: tasks, error: tasksError } = await supabase
    .from('tasks')
    .select('id')
    .eq('zone_type', zoneType);

  if (tasksError) {
    console.error('获取专区任务失败:', tasksError);
    throw tasksError;
  }

  if (!tasks || tasks.length === 0) {
    return [];
  }

  const taskIds = tasks.map(t => t.id);

  // 第二步：获取这些任务的评价记录
  const { data: ratings, error } = await supabase
    .from('ratings')
    .select('*')
    .eq('ratee_id', userId)
    .in('task_id', taskIds)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('获取专区评价记录失败:', error);
    throw error;
  }

  if (!ratings || ratings.length === 0) {
    return [];
  }

  // 第三步：获取评价者信息和任务详情
  const raterIds = [...new Set(ratings.map(r => r.rater_id))];

  const [ratersData, tasksData] = await Promise.all([
    supabase.from('profiles').select('id, nickname, phone, avatar_url').in('id', raterIds),
    supabase.from('tasks').select('id, title, zone_type, created_at').in('id', taskIds),
  ]);

  // 创建映射表
  const ratersMap = new Map(ratersData.data?.map(r => [r.id, r]) || []);
  const tasksMap = new Map(tasksData.data?.map(t => [t.id, t]) || []);

  // 组合数据
  return ratings.map(rating => ({
    ...rating,
    rater: ratersMap.get(rating.rater_id),
    task: tasksMap.get(rating.task_id),
  })) as ReviewWithTask[];
};

// ============ 任务问答区 ============

/**
 * 获取任务的问答列表
 * @param taskId 任务ID
 * @returns 问答列表（包含用户信息和回复）
 */
export const getTaskQA = async (taskId: string) => {
  // 第一步：获取所有顶级留言（未折叠的）
  const { data: topLevelQA, error: qaError } = await supabase
    .from('task_qa')
    .select('*')
    .eq('task_id', taskId)
    .is('parent_id', null)
    .eq('is_folded', false)
    .order('created_at', { ascending: true });

  if (qaError) throw qaError;
  if (!topLevelQA || topLevelQA.length === 0) return [];

  // 第二步：获取所有回复
  const topLevelIds = topLevelQA.map(qa => qa.id);
  const { data: replies, error: repliesError } = await supabase
    .from('task_qa')
    .select('*')
    .in('parent_id', topLevelIds)
    .eq('is_folded', false)
    .order('created_at', { ascending: true });

  if (repliesError) throw repliesError;

  // 第三步：获取所有用户信息和信用分
  const allQA = [...topLevelQA, ...(replies || [])];
  const userIds = [...new Set(allQA.map(qa => qa.user_id))];

  const [usersData, creditScoresData] = await Promise.all([
    supabase.from('profiles').select('id, nickname, phone, avatar_url').in('id', userIds),
    supabase.from('credit_scores').select('user_id, creator_score').in('user_id', userIds),
  ]);

  // 创建映射表
  const usersMap = new Map(usersData.data?.map(u => [u.id, u]) || []);
  const creditScoresMap = new Map(creditScoresData.data?.map(c => [c.user_id, c.creator_score]) || []);

  // 组合回复数据
  const repliesWithUser = (replies || []).map(reply => ({
    ...reply,
    user: usersMap.get(reply.user_id),
    credit_score: creditScoresMap.get(reply.user_id),
  }));

  // 创建回复映射表（按parent_id分组）
  const repliesMap = new Map<string, typeof repliesWithUser>();
  for (const reply of repliesWithUser) {
    if (reply.parent_id) {
      if (!repliesMap.has(reply.parent_id)) {
        repliesMap.set(reply.parent_id, []);
      }
      repliesMap.get(reply.parent_id)!.push(reply);
    }
  }

  // 组合顶级留言数据
  return topLevelQA.map(qa => ({
    ...qa,
    user: usersMap.get(qa.user_id),
    credit_score: creditScoresMap.get(qa.user_id),
    replies: repliesMap.get(qa.id) || [],
  }));
};

/**
 * 发表问答留言
 * @param taskId 任务ID
 * @param content 留言内容
 * @returns 新创建的留言
 */
export const createTaskQA = async (taskId: string, content: string) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('未登录');

  const { data, error } = await supabase
    .from('task_qa')
    .insert({
      task_id: taskId,
      user_id: user.id,
      content,
      parent_id: null,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

/**
 * 回复问答留言（仅任务发布者）
 * @param parentId 父留言ID
 * @param content 回复内容
 * @returns 新创建的回复
 */
export const replyTaskQA = async (parentId: string, content: string) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('未登录');

  // 获取父留言的task_id
  const { data: parentQA, error: parentError } = await supabase
    .from('task_qa')
    .select('task_id')
    .eq('id', parentId)
    .single();

  if (parentError) throw parentError;
  if (!parentQA) throw new Error('父留言不存在');

  const { data, error } = await supabase
    .from('task_qa')
    .insert({
      task_id: parentQA.task_id,
      user_id: user.id,
      content,
      parent_id: parentId,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

/**
 * 折叠问答留言（仅任务发布者）
 * @param qaId 留言ID
 * @returns 更新后的留言
 */
export const foldTaskQA = async (qaId: string) => {
  const { data, error } = await supabase
    .from('task_qa')
    .update({ is_folded: true })
    .eq('id', qaId)
    .select()
    .single();

  if (error) throw error;
  return data;
};

/**
 * 举报问答留言
 * @param qaId 留言ID
 * @param reason 举报原因
 * @returns 举报记录
 */
export const reportTaskQA = async (qaId: string, reason: string) => {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('未登录');

  const { data, error } = await supabase
    .from('task_qa_reports')
    .insert({
      qa_id: qaId,
      reporter_id: user.id,
      reason,
    })
    .select()
    .single();

  if (error) {
    // 如果是重复举报错误，返回友好提示
    if (error.code === '23505') {
      throw new Error('您已经举报过这条留言了');
    }
    throw error;
  }
  return data;
};

/**
 * 检查用户是否被禁言
 * @param userId 用户ID
 * @returns 是否被禁言
 */
export const checkUserBanned = async (userId: string) => {
  const { data, error } = await supabase
    .from('qa_banned_users')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return false;

  // 如果banned_until为null，表示永久禁言
  if (!data.banned_until) return true;

  // 检查是否还在禁言期内
  return new Date(data.banned_until) > new Date();
};

/**
 * 检查用户是否有发言权限
 * @param userId 用户ID
 * @returns 权限检查结果
 */
export const checkQAPermission = async (userId: string) => {
  // 检查是否被禁言
  const isBanned = await checkUserBanned(userId);
  if (isBanned) {
    return {
      canPost: false,
      reason: '您已被禁言，无法在问答区发言',
    };
  }

  // 检查信用分（使用创作者信用分）
  const creditScore = await getCreditScore(userId);
  if (!creditScore || creditScore.creator_score < 85) {
    return {
      canPost: false,
      reason: '创作者信用分需达到85分才能在问答区发言',
    };
  }

  return {
    canPost: true,
    reason: '',
  };
};

// ==================== 动态信用额度系统 ====================

/**
 * 获取用户额度点详情
 */
export const getUserQuotaDetails = async (userId: string) => {
  const { data, error } = await supabase.rpc('get_user_quota_details', {
    p_user_id: userId
  });

  if (error) throw error;
  return data as {
    credit_score: number;
    total_points: number;
    used_points: number;
    available_points: number;
  };
};

/**
 * 检查用户是否有足够的额度点
 */
export const checkUserQuotaAvailable = async (userId: string, requiredPoints: number) => {
  const { data, error } = await supabase.rpc('check_user_quota_available', {
    p_user_id: userId,
    p_required_points: requiredPoints
  });

  if (error) throw error;
  return data as boolean;
};

/**
 * 扣减用户额度点（申请任务时）
 */
export const deductUserQuotaPoints = async (userId: string, taskId: string, points: number) => {
  const { data, error } = await supabase.rpc('deduct_user_quota_points', {
    p_user_id: userId,
    p_task_id: taskId,
    p_points: points
  });

  if (error) throw error;
  return data as {
    success: boolean;
    error?: string;
    available?: number;
    used?: number;
    required?: number;
  };
};

/**
 * 返还用户额度点（任务结束/取消时）
 */
export const refundUserQuotaPoints = async (userId: string, taskId: string, points: number) => {
  const { data, error } = await supabase.rpc('refund_user_quota_points', {
    p_user_id: userId,
    p_task_id: taskId,
    p_points: points
  });

  if (error) throw error;
  return data as {
    success: boolean;
    available: number;
    used: number;
  };
};

/**
 * 获取所有额度规则
 */
export const getQuotaRules = async () => {
  const { data, error } = await supabase
    .from('quota_rules')
    .select('*')
    .eq('is_active', true)
    .order('rule_type')
    .order('min_value');

  if (error) throw error;
  return data;
};

/**
 * 计算任务消耗的额度点
 */
export const calculateTaskQuotaCost = (budget: number): number => {
  if (budget === 0) return 0; // 免费任务不消耗额度点
  if (budget <= 100) return 1;
  if (budget <= 500) return 2;
  if (budget <= 2000) return 3;
  return 4;
};

/**
 * 计算用户应有的额度点（基于信用分）
 */
export const calculateUserQuotaPoints = (creditScore: number): number => {
  if (creditScore < 75) return 1;
  if (creditScore < 90) return 3;
  if (creditScore < 95) return 5;
  return 8;
};

/**
 * 检查用户在免费专区的每周发布限制
 * 限制：每个用户每周最多在免费专区发布2条任务
 */
export const checkFreeZoneWeeklyLimit = async (userId: string): Promise<{
  can_publish: boolean;
  published_count: number;
  weekly_limit: number;
  week_start: string;
  week_end: string;
}> => {
  const { data, error } = await supabase.rpc('check_free_zone_weekly_limit', {
    user_id: userId,
  });

  if (error) {
    console.error('检查免费专区发布限制失败:', error);
    throw error;
  }

  return data;
};

/**
 * 自动清理过期任务
 */
export const cancelExpiredTasks = async (): Promise<{
  success: boolean;
  cancelled_count: number;
  message: string;
}> => {
  const { data, error } = await supabase.rpc('cancel_expired_tasks');

  if (error) {
    console.error('自动清理过期任务失败:', error);
    throw error;
  }

  return data;
};

// ============ 短信验证码相关 ============

/**
 * 发送短信验证码
 * @param mobile 手机号
 * @param purpose 业务类型，默认为 task_payment
 */
export const sendSmsCode = async (mobile: string, purpose: string = 'task_payment') => {
  const { data, error } = await supabase.rpc('send_sms_code', {
    p_mobile: mobile,
    p_purpose: purpose
  });

  if (error) {
    console.error('发送验证码失败:', error);
    throw error;
  }

  return data as {
    success: boolean;
    message: string;
    debug_code?: string;
    expires_in: number;
  };
};

/**
 * 验证短信验证码
 * @param mobile 手机号
 * @param code 验证码
 * @param purpose 业务类型，默认为 task_payment
 */
export const verifySmsCode = async (mobile: string, code: string, purpose: string = 'task_payment') => {
  const { data, error } = await supabase.rpc('verify_sms_code', {
    p_mobile: mobile,
    p_code: code,
    p_purpose: purpose
  });

  if (error) {
    console.error('验证码校验失败:', error);
    throw error;
  }

  return data as {
    success: boolean;
    message: string;
  };
};

