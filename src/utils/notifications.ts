import { createNotification, createNotifications } from '@/db/api';
import type { NotificationType, NotificationMetadata } from '@/types/types';

/**
 * 通知辅助函数
 * 用于在各种业务场景下创建通知
 */

interface NotificationParams {
  userId: string;
  type: NotificationType;
  title: string;
  content: string;
  relatedType: 'task' | 'user' | 'system';
  relatedId?: string;
  metadata?: NotificationMetadata;
}

// 创建单个通知
export const sendNotification = async (params: NotificationParams) => {
  try {
    console.log('[通知系统] 准备发送通知:', {
      userId: params.userId,
      type: params.type,
      title: params.title,
    });
    
    const notificationData = {
      user_id: params.userId,
      type: params.type,
      title: params.title,
      content: params.content,
      related_type: params.relatedType,
      related_id: params.relatedId,
      metadata: params.metadata,
    };
    
    console.log('[通知系统] 通知数据:', notificationData);
    
    await createNotification(notificationData);
    
    console.log('[通知系统] 通知发送成功:', params.title);
  } catch (error: any) {
    console.error('[通知系统] ❌❌❌ 发送通知失败 ❌❌❌');
    console.error('[通知系统] 错误对象:', error);
    console.error('[通知系统] 错误消息:', error?.message);
    console.error('[通知系统] 错误代码:', error?.code);
    console.error('[通知系统] 错误详情:', error?.details);
    console.error('[通知系统] 错误提示:', error?.hint);
    console.error('[通知系统] 失败的通知参数:', params);
    // 重新抛出错误，让调用者知道失败了
    throw error;
  }
};

// 批量创建通知
export const sendBatchNotifications = async (notifications: NotificationParams[]) => {
  try {
    console.log('[通知系统] 准备批量发送通知:', {
      count: notifications.length,
      types: notifications.map(n => n.type),
    });
    
    const notificationData = notifications.map(n => ({
      user_id: n.userId,
      type: n.type,
      title: n.title,
      content: n.content,
      related_type: n.relatedType,
      related_id: n.relatedId,
      metadata: n.metadata,
    }));
    
    console.log('[通知系统] 通知数据:', notificationData);
    
    await createNotifications(notificationData);
    
    console.log('[通知系统] 批量通知发送成功');
  } catch (error) {
    console.error('[通知系统] 批量发送通知失败:', error);
    console.error('[通知系统] 失败的通知列表:', notifications);
    // 重新抛出错误，让调用者知道失败了
    throw error;
  }
};

// ============ 任务相关通知 ============

// 任务申请通知（发送给发布者）
export const notifyTaskApply = async (
  publisherId: string,
  taskId: string,
  taskTitle: string,
  applicantCount: number
) => {
  await sendNotification({
    userId: publisherId,
    type: 'task_apply',
    title: '有人申请了您的任务',
    content: `${applicantCount}位创作者申请了您的任务《${taskTitle}》`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      applicant_count: applicantCount,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 申请满额通知（发送给发布者）
export const notifyApplyFull = async (
  publisherId: string,
  taskId: string,
  taskTitle: string,
  maxApplications: number
) => {
  await sendNotification({
    userId: publisherId,
    type: 'apply_full',
    title: '任务申请人数已满',
    content: `任务《${taskTitle}》申请人数已满${maxApplications}人，请及时选择创作者`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      applicant_count: maxApplications,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 匹配成功通知（发送给发布者）
export const notifyMatchSuccess = async (
  publisherId: string,
  taskId: string,
  taskTitle: string,
  creatorName: string
) => {
  await sendNotification({
    userId: publisherId,
    type: 'match_success',
    title: '任务匹配成功',
    content: `您已选择创作者@${creatorName}，任务《${taskTitle}》已开始。任务页面已开启专属1v1聊天通道，可随时沟通交流`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      creator_name: creatorName,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 被选中通知（发送给创作者）
export const notifySelected = async (
  creatorId: string,
  taskId: string,
  taskTitle: string,
  publisherName: string
) => {
  await sendNotification({
    userId: creatorId,
    type: 'selected',
    title: '恭喜！您已被选中',
    content: `您已被选中制作《${taskTitle}》，任务页面已开启专属1v1聊天通道，可与发布者@${publisherName}随时沟通`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      publisher_name: publisherName,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 申请被拒通知（批量发送给未被选中的创作者）
export const notifyApplicationsRejected = async (
  creatorIds: string[],
  taskId: string,
  taskTitle: string
) => {
  const notifications = creatorIds.map(creatorId => ({
    userId: creatorId,
    type: 'application_rejected' as NotificationType,
    title: '申请未通过',
    content: `很遗憾，您申请的任务《${taskTitle}》未被选中`,
    relatedType: 'task' as const,
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      action_url: '/tasks',
    },
  }));

  await sendBatchNotifications(notifications);
};

// 作品提交通知（发送给发布者）
export const notifyWorkSubmitted = async (
  publisherId: string,
  taskId: string,
  taskTitle: string,
  creatorName: string
) => {
  await sendNotification({
    userId: publisherId,
    type: 'work_submitted',
    title: '创作者已提交作品',
    content: `创作者@${creatorName}已提交作品，请及时验收`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      creator_name: creatorName,
      action_url: `/tasks/${taskId}/chat`,
    },
  });
};

// 验收通过通知（发送给创作者）
export const notifyReviewPassed = async (
  creatorId: string,
  taskId: string,
  taskTitle: string
) => {
  await sendNotification({
    userId: creatorId,
    type: 'review_passed',
    title: '作品已通过验收',
    content: `您的作品已通过验收，任务《${taskTitle}》已完成`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 需修改通知（发送给创作者）
export const notifyNeedRevision = async (
  creatorId: string,
  taskId: string,
  taskTitle: string,
  feedback: string
) => {
  await sendNotification({
    userId: creatorId,
    type: 'need_revision',
    title: '发布者要求修改作品',
    content: `发布者要求修改作品《${taskTitle}》，请查看详情`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      feedback,
      action_url: `/tasks/${taskId}/chat`,
    },
  });
};

// 任务确认通知（发送给对方）
export const notifyTaskConfirmed = async (
  receiverId: string,
  taskId: string,
  taskTitle: string,
  role: 'publisher' | 'creator'
) => {
  const roleText = role === 'publisher' ? '发布者' : '创作者';
  const actionText = role === 'publisher' ? '收到作品' : '完成任务';
  
  await sendNotification({
    userId: receiverId,
    type: 'task_confirmed',
    title: `${roleText}已确认任务`,
    content: `任务「${taskTitle}」的${roleText}已确认${actionText}`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      role,
      action_url: `/tasks/${taskId}/chat`,
    },
  });
};

// 评价通知（发送给被评价者）
export const notifyReviewReceived = async (
  revieweeId: string,
  taskId: string,
  taskTitle: string,
  rating: number
) => {
  await sendNotification({
    userId: revieweeId,
    type: 'review_received',
    title: '收到新评价',
    content: `您在任务「${taskTitle}」中收到了${rating}星评价`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      rating,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 任务完成通知（发送给双方）
export const notifyTaskCompleted = async (
  userIds: string[],
  taskId: string,
  taskTitle: string
) => {
  const notifications = userIds.map(userId => ({
    userId,
    type: 'task_completed' as NotificationType,
    title: '任务已完成',
    content: `任务《${taskTitle}》已完成，感谢合作！`,
    relatedType: 'task' as const,
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      action_url: `/tasks/${taskId}`,
    },
  }));

  await sendBatchNotifications(notifications);
};

// 任务取消通知（发送给相关方）
export const notifyTaskCancelled = async (
  userIds: string[],
  taskId: string,
  taskTitle: string,
  reason?: string
) => {
  const notifications = userIds.map(userId => ({
    userId,
    type: 'task_cancelled' as NotificationType,
    title: '任务已取消',
    content: `任务《${taskTitle}》已被取消${reason ? `，原因：${reason}` : ''}`,
    relatedType: 'task' as const,
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      reason,
      action_url: '/my-tasks',
    },
  }));

  await sendBatchNotifications(notifications);
};

// ============ 系统提醒通知 ============

// 额度释放提醒（发送给创作者）
export const notifyQuotaReleased = async (
  creatorId: string,
  currentTasksCount: number
) => {
  await sendNotification({
    userId: creatorId,
    type: 'quota_released',
    title: '任务额度已释放',
    content: `您的任务额度已释放，当前可接${5 - currentTasksCount}个任务`,
    relatedType: 'system',
    metadata: {
      current_tasks_count: currentTasksCount,
      action_url: '/tasks',
    },
  });
};

// 评价提醒（发送给双方）
export const notifyReviewReminder = async (
  userId: string,
  taskId: string,
  taskTitle: string
) => {
  await sendNotification({
    userId,
    type: 'review_reminder',
    title: '请为合作方评价',
    content: `请为任务《${taskTitle}》的合作方评价`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      action_url: `/tasks/${taskId}`,
    },
  });
};

// 信用分减分通知（只在减分时发送）
export const notifyCreditDeduction = async (
  userId: string,
  newRating: number,
  change: number,
  actionType: string
) => {
  const actionTypeLabels: Record<string, string> = {
    bad_rating: '收到差评',
    overtime_delivery: '超时交付',
    creator_cancel: '取消任务',
    publisher_cancel: '任务被取消',
    score_decay: '不活跃扣分',
  };

  const actionLabel = actionTypeLabels[actionType] || actionType;

  await sendNotification({
    userId,
    type: 'credit_updated',
    title: '信用分已扣减',
    content: `${actionLabel}，您的信用分已更新至${newRating.toFixed(0)}分（${change.toFixed(1)}分）`,
    relatedType: 'system',
    metadata: {
      new_rating: newRating,
      change,
      action_type: actionType,
      action_url: '/profile',
    },
  });
};

// 截止时间提醒（发送给创作者）
export const notifyDeadlineReminder = async (
  creatorId: string,
  taskId: string,
  taskTitle: string,
  hoursLeft: number
) => {
  await sendNotification({
    userId: creatorId,
    type: 'deadline_reminder',
    title: '任务即将截止',
    content: `任务《${taskTitle}》还有${hoursLeft}小时截止，请及时提交`,
    relatedType: 'task',
    relatedId: taskId,
    metadata: {
      task_id: taskId,
      task_title: taskTitle,
      hours_left: hoursLeft,
      action_url: `/tasks/${taskId}/chat`,
    },
  });
};
