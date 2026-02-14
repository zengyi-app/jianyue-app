// 评价弹窗组件
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Star, Clock } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { getRatingLabel } from '@/lib/credit';
import { toast } from 'sonner';
import AutoRatingNotice from '@/components/rating/AutoRatingNotice';

interface RatingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string;
  rateeId: string;
  rateeName: string;
  raterRole: 'creator' | 'publisher';
  onSuccess?: () => void;
}

export default function RatingDialog({
  open,
  onOpenChange,
  taskId,
  rateeId,
  rateeName,
  raterRole,
  onSuccess,
}: RatingDialogProps) {
  const [rating, setRating] = useState(5);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isOntimeDelivery, setIsOntimeDelivery] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (rating < 1) {
      toast.error('请选择评分');
      return;
    }

    try {
      setSubmitting(true);

      const requestBody = {
        task_id: taskId,
        ratee_id: rateeId,
        rater_role: raterRole,
        rating,
        comment: comment.trim() || null,
        is_ontime_delivery: raterRole === 'publisher' ? isOntimeDelivery : null,
      };

      console.log('[RatingDialog] 提交评价', requestBody);

      const { data, error } = await supabase.functions.invoke('submit-rating', {
        body: requestBody,
      });

      console.log('[RatingDialog] 评价结果', { data, error });

      if (error) throw error;

      toast.success('评价提交成功');
      onOpenChange(false);
      onSuccess?.();

      // 重置表单
      setRating(5);
      setComment('');
      setIsOntimeDelivery(false);
    } catch (error: any) {
      console.error('提交评价失败:', error);
      toast.error(error.message || '提交评价失败');
    } finally {
      setSubmitting(false);
    }
  };

  const displayRating = hoveredRating || rating;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>评价{raterRole === 'creator' ? '发布者' : '创作者'}</DialogTitle>
          <DialogDescription>
            请对 <span className="font-medium text-foreground">{rateeName}</span> 在本次任务中的表现进行评价
          </DialogDescription>
        </DialogHeader>

        {/* 可滚动内容区域 */}
        <div className="space-y-4 py-2 overflow-y-auto flex-1">
          {/* 星级评分 */}
          <div className="space-y-2">
            <Label>评分</Label>
            <div className="flex items-center gap-4">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className="transition-transform hover:scale-110"
                    onMouseEnter={() => setHoveredRating(star)}
                    onMouseLeave={() => setHoveredRating(0)}
                    onClick={() => setRating(star)}
                  >
                    <Star
                      className={`w-8 h-8 ${
                        star <= displayRating
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'fill-none text-muted-foreground'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="text-sm">
                <div className="font-medium">{getRatingLabel(displayRating)}</div>
                <div className="text-xs text-muted-foreground">{displayRating} 星</div>
              </div>
            </div>
          </div>

          {/* 评价内容 */}
          <div className="space-y-2">
            <Label htmlFor="comment">评价内容（选填）</Label>
            <Textarea
              id="comment"
              placeholder={
                raterRole === 'creator'
                  ? '分享您对发布者的评价，如沟通效率、需求明确度、付款及时性等...'
                  : '分享您对创作者的评价，如作品质量、交付及时性、沟通配合度等...'
              }
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={500}
            />
            <div className="text-xs text-muted-foreground text-right">{comment.length}/500</div>
          </div>

          {/* 准时交付标记（仅发布者评价创作者时显示） */}
          {raterRole === 'publisher' && (
            <div className="flex items-start space-x-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
              <Checkbox
                id="ontime-delivery"
                checked={isOntimeDelivery}
                onCheckedChange={(checked) => setIsOntimeDelivery(checked as boolean)}
              />
              <div className="flex-1 space-y-1">
                <Label
                  htmlFor="ontime-delivery"
                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer flex items-center gap-2"
                >
                  <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  标记为准时交付
                </Label>
                <p className="text-xs text-muted-foreground">
                  即使超过约定时间，但您认为创作者的交付是及时的，可勾选此项
                </p>
              </div>
            </div>
          )}

          {/* 评价提示 */}
          <div className="bg-muted p-3 rounded-lg text-sm space-y-1">
            <div className="font-medium text-xs">评价说明：</div>
            <ul className="text-xs text-muted-foreground space-y-0.5 ml-4 list-disc">
              <li>4星及以上为好评，将提升对方信用分</li>
              <li>3星为中评，不影响信用分</li>
              <li>2星及以下为差评，将降低对方信用分</li>
            </ul>
          </div>

          {/* 自动评价提示 */}
          <AutoRatingNotice variant="compact" />
        </div>

        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? '提交中...' : '提交评价'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
