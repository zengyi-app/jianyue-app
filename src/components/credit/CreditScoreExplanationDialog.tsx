// 信用分说明对话框组件
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { HelpCircle, CheckCircle2, Clock, Star, Award, Zap, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface CreditScoreExplanationDialogProps {
  role: 'creator' | 'publisher';
  currentScore: number;
}

export default function CreditScoreExplanationDialog({ role, currentScore }: CreditScoreExplanationDialogProps) {
  const isCreator = role === 'creator';

  // 获取信用等级
  const getCreditLevel = (score: number) => {
    if (score >= 95) return { label: '卓越', variant: 'default' as const, desc: '行业翘楚，平台顶尖用户，享有最高优先级和专属特权' };
    if (score >= 90) return { label: '优秀', variant: 'default' as const, desc: '平台标杆，享有专属标识，在竞标中脱颖而出' };
    if (score >= 80) return { label: '良好', variant: 'secondary' as const, desc: `可靠能手，备受${isCreator ? '雇主' : '创作者'}信任` };
    if (score >= 70) return { label: '中等', variant: 'outline' as const, desc: `稳定伙伴，拥有不错的${isCreator ? '接单' : '合作'}机会` };
    if (score >= 60) return { label: '及格', variant: 'destructive' as const, desc: '新人起步，请继续加油积累' };
    return { label: '待提升', variant: 'destructive' as const, desc: '需要努力提升信用分' };
  };

  const creditLevel = getCreditLevel(currentScore);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
          <HelpCircle className="h-4 w-4 text-muted-foreground hover:text-primary transition-colors" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Award className="w-6 h-6 text-primary" />
            {isCreator ? '创作者信用分说明' : '发布者信用分说明'}
          </DialogTitle>
          <DialogDescription>
            了解信用分的评估方式，提升您的平台信誉
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* 当前信用分展示 */}
          <div className="bg-gradient-to-r from-primary/10 to-secondary/10 rounded-lg p-4 border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">您的当前信用分</p>
                <p className="text-4xl font-bold text-primary">{currentScore}</p>
              </div>
              <Badge variant={creditLevel.variant} className="text-base px-4 py-2">
                {creditLevel.label}
              </Badge>
            </div>
          </div>

          {/* 信用分如何评估 */}
          <div>
            <h3 className="text-lg font-semibold mb-3">信用分如何计算？</h3>
            <p className="text-sm text-muted-foreground mb-4">
              剪约采用<strong>实时累计积分制</strong>，每次任务行为都会即时影响您的信用分。初始分为<strong>80分</strong>，通过完成任务、获得好评等行为累积分数，目标是让积极用户稳定维持在<strong>90分以上</strong>。
            </p>
            <div className="space-y-3">
              <div className="bg-green-50 dark:bg-green-950 rounded-lg p-3 border border-green-200 dark:border-green-800">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-medium text-green-900 dark:text-green-100 mb-1">完成任务 +分</h4>
                    <p className="text-sm text-green-700 dark:text-green-300">
                      每完成一个任务，根据任务权重获得加分（权重 × 1.5）
                    </p>
                  </div>
                </div>
              </div>

              {isCreator && (
                <div className="bg-blue-50 dark:bg-blue-950 rounded-lg p-3 border border-blue-200 dark:border-blue-800">
                  <div className="flex items-start gap-2">
                    <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-1">按时交付 +分</h4>
                      <p className="text-sm text-blue-700 dark:text-blue-300">
                        在约定时间内提交作品，额外获得加分（权重 × 1.0）
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-yellow-50 dark:bg-yellow-950 rounded-lg p-3 border border-yellow-200 dark:border-yellow-800">
                <div className="flex items-start gap-2">
                  <Star className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-medium text-yellow-900 dark:text-yellow-100 mb-1">获得好评 +分</h4>
                    <p className="text-sm text-yellow-700 dark:text-yellow-300">
                      获得4星或5星评价，获得<strong>最高加分</strong>（权重 × 2.0）
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-red-50 dark:bg-red-950 rounded-lg p-3 border border-red-200 dark:border-red-800">
                <div className="flex items-start gap-2">
                  <Zap className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="font-medium text-red-900 dark:text-red-100 mb-1">扣分行为（温和化）</h4>
                    <p className="text-sm text-red-700 dark:text-red-300">
                      收到差评（固定-5分）、超时交付（-权重×1.0）、取消任务（-权重×2.0）
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
              <p className="text-sm text-foreground">
                <strong>任务权重</strong>：根据任务金额和专区计算，金额越高、专区越专业，权重越大，加减分幅度也越大。
              </p>
            </div>

            <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-blue-900 dark:text-blue-100 mb-2">
                <strong>智能调节机制</strong>：
              </p>
              <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1 ml-4 list-disc">
                <li><strong>新手加速</strong>：前3个任务加减分×1.5，快速建立初始信用</li>
                <li><strong>分数修复</strong>：收到差评后，连续获得2次好评，可返还50%差评扣分</li>
                <li><strong>活跃激励</strong>：连续30天未接单，扣2分，鼓励持续活跃</li>
              </ul>
            </div>

            <div className="mt-4 p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
              <p className="text-sm text-green-900 dark:text-green-100">
                <strong>💡 温和正向的规则</strong>：差评扣分与金额脱钩（固定-5分），好评价值最高（×2.0），让积极用户更容易达到并维持90分以上的"优秀"等级。
              </p>
            </div>
          </div>

          {/* 如何提升信用分 */}
          <div>
            <h3 className="text-lg font-semibold mb-3">如何提升我的信用分？</h3>
            <div className="space-y-2 text-sm">
              {isCreator ? (
                <>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">优选任务：</span>
                    <span>积极接单并成功完成，尤其是挑战预算更高、专业要求更高的任务</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">守时交付：</span>
                    <span>严格遵守截止时间，养成按时交付的好习惯</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">追求好评：</span>
                    <span>用心完成每一单，努力获得雇主的4星或5星好评</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">避免扣分：</span>
                    <span>注意避免超时交付和收到差评，这些都会直接影响分数</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">持续发布：</span>
                    <span>发布更多任务，并确保任务顺利完成</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">及时验收：</span>
                    <span>及时验收作品，避免任务长期停滞</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary font-medium shrink-0">公正评价：</span>
                    <span>给予创作者公正的评价，获得创作者的好评</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 信用等级有什么用 */}
          <div>
            <h3 className="text-lg font-semibold mb-3">信用等级有什么用？</h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-start gap-3 p-3 bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950 dark:to-yellow-950 rounded-lg border-2 border-amber-300 dark:border-amber-700">
                <Badge className="shrink-0 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-white border-0">卓越</Badge>
                <div>
                  <p className="font-bold text-amber-900 dark:text-amber-100">95-100分</p>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                    行业翘楚，平台顶尖用户，享有最高优先级和专属特权
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-purple-50 dark:bg-purple-950 rounded-lg border border-purple-200 dark:border-purple-800">
                <Badge variant="default" className="shrink-0">优秀</Badge>
                <div>
                  <p className="font-medium text-purple-900 dark:text-purple-100">90-94分</p>
                  <p className="text-xs text-purple-700 dark:text-purple-300 mt-1">
                    平台标杆，享有专属标识，在竞标中脱颖而出
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
                <Badge variant="secondary" className="shrink-0">良好</Badge>
                <div>
                  <p className="font-medium text-blue-900 dark:text-blue-100">80-89分</p>
                  <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                    可靠能手，备受{isCreator ? '雇主' : '创作者'}信任
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                <Badge variant="outline" className="shrink-0">中等</Badge>
                <div>
                  <p className="font-medium text-green-900 dark:text-green-100">70-79分</p>
                  <p className="text-xs text-green-700 dark:text-green-300 mt-1">
                    稳定伙伴，拥有不错的{isCreator ? '接单' : '合作'}机会
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-orange-50 dark:bg-orange-950 rounded-lg border border-orange-200 dark:border-orange-800">
                <Badge variant="destructive" className="shrink-0">及格</Badge>
                <div>
                  <p className="font-medium text-orange-900 dark:text-orange-100">60-69分</p>
                  <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                    新人起步，请继续加油积累
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
              <p className="text-sm text-center text-foreground font-medium">
                持续提供优质服务，您的信用等级和{isCreator ? '接单' : '合作'}机会都会稳步提升！
              </p>
            </div>
          </div>

          {/* 自动评价规则 */}
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-2">
                <p className="font-medium text-sm">自动评价规则</p>
                <p className="text-xs text-muted-foreground">
                  为了保证平台信用体系的正常运行，任务完成后24小时内如果双方未完成评价，系统将自动给予5星好评。
                </p>
                <p className="text-xs text-muted-foreground">
                  建议您及时完成评价，真实的评价有助于建立更好的信用体系。
                </p>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      </DialogContent>
    </Dialog>
  );
}
