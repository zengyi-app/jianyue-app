import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import UserCreditPopover from '@/components/user/UserCreditPopover';
import { getTasks } from '@/db/api';
import type { Task, TaskStatus } from '@/types/types';
import { Clock, DollarSign, Search, Filter, X, SlidersHorizontal, User, Users } from 'lucide-react';
import { toast } from 'sonner';
import { formatUserDisplayName } from '@/utils/format';
import { formatDeadlineShort, isDeadlineSoon, isDeadlinePassed } from '@/utils/time';
import { cn } from '@/lib/utils';

// 任务类型选项
const TASK_TYPES = [
  '短视频',
  'Vlog',
  '宣传视频',
  '企业视频',
  '产品展示',
  '教程视频',
  '活动记录',
  '婚礼视频',
  '其他',
];

// 排序选项
type SortOption = 'latest' | 'price_high' | 'price_low' | 'deadline';

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filteredTasks, setFilteredTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 搜索和筛选状态
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    loadTasks();
  }, []);

  useEffect(() => {
    applyFiltersAndSort();
  }, [tasks, searchKeyword, selectedType, minPrice, maxPrice, deadlineFilter, sortBy]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      // 只获取可申请状态的任务
      const data = await getTasks({ status: 'published' });
      setTasks(data);
    } catch (error) {
      console.error('加载任务失败:', error);
      toast.error('加载任务失败');
    } finally {
      setLoading(false);
    }
  };

  // 应用筛选和排序
  const applyFiltersAndSort = () => {
    let result = [...tasks];

    // 关键词搜索（标题、描述、类型标签、价格、发布者）
    if (searchKeyword.trim()) {
      const keyword = searchKeyword.toLowerCase();
      result = result.filter((task) => {
        // 搜索标题
        if (task.title.toLowerCase().includes(keyword)) return true;
        
        // 搜索描述
        if (task.description.toLowerCase().includes(keyword)) return true;
        
        // 搜索类型标签
        if (task.tags?.some(tag => tag.toLowerCase().includes(keyword))) return true;
        
        // 搜索价格（支持搜索数字）
        const budget = typeof task.budget === 'string' ? task.budget : task.budget.toString();
        if (budget.includes(keyword)) return true;
        
        // 搜索发布者昵称或手机号
        if (task.publisher?.nickname?.toLowerCase().includes(keyword)) return true;
        if (task.publisher?.phone?.includes(keyword)) return true;
        
        return false;
      });
    }

    // 任务类型筛选
    if (selectedType !== 'all') {
      result = result.filter((task) => task.tags?.includes(selectedType));
    }

    // 价格范围筛选
    if (minPrice) {
      const min = parseFloat(minPrice);
      result = result.filter((task) => {
        const budget = typeof task.budget === 'string' ? parseFloat(task.budget) : task.budget;
        return budget >= min;
      });
    }
    if (maxPrice) {
      const max = parseFloat(maxPrice);
      result = result.filter((task) => {
        const budget = typeof task.budget === 'string' ? parseFloat(task.budget) : task.budget;
        return budget <= max;
      });
    }

    // 截止时间筛选
    if (deadlineFilter !== 'all') {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
      result = result.filter((task) => {
        const deadline = new Date(task.deadline);
        
        switch (deadlineFilter) {
          case 'today':
            return deadline >= today && deadline < new Date(today.getTime() + 24 * 60 * 60 * 1000);
          case 'week':
            const weekLater = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
            return deadline >= today && deadline < weekLater;
          case 'month':
            const monthLater = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
            return deadline >= today && deadline < monthLater;
          default:
            return true;
        }
      });
    }

    // 排序
    result.sort((a, b) => {
      switch (sortBy) {
        case 'price_high': {
          const budgetA = typeof a.budget === 'string' ? parseFloat(a.budget) : a.budget;
          const budgetB = typeof b.budget === 'string' ? parseFloat(b.budget) : b.budget;
          return budgetB - budgetA;
        }
        case 'price_low': {
          const budgetA = typeof a.budget === 'string' ? parseFloat(a.budget) : a.budget;
          const budgetB = typeof b.budget === 'string' ? parseFloat(b.budget) : b.budget;
          return budgetA - budgetB;
        }
        case 'deadline':
          return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
        case 'latest':
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });

    setFilteredTasks(result);
  };

  // 清空所有筛选
  const clearFilters = () => {
    setSearchKeyword('');
    setSelectedType('all');
    setMinPrice('');
    setMaxPrice('');
    setDeadlineFilter('all');
    setSortBy('latest');
  };

  // 检查是否有活动的筛选
  const hasActiveFilters = () => {
    return (
      searchKeyword.trim() !== '' ||
      selectedType !== 'all' ||
      minPrice !== '' ||
      maxPrice !== '' ||
      deadlineFilter !== 'all' ||
      sortBy !== 'latest'
    );
  };

  const getStatusText = (status: TaskStatus) => {
    const statusMap: Record<TaskStatus, string> = {
      published: '可申请',
      in_progress: '进行中',
      submitted: '已提交作品',
      completed: '已完成',
      cancelled: '已取消',
      disputed: '仲裁中',
      arbitration_completed: '仲裁完成',
    };
    return statusMap[status] || status;
  };

  const getStatusVariant = (status: TaskStatus) => {
    const variantMap: Record<TaskStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
      published: 'default',
      in_progress: 'secondary',
      submitted: 'secondary',
      completed: 'outline',
      cancelled: 'destructive',
      disputed: 'default',
      arbitration_completed: 'outline',
    };
    return variantMap[status] || 'default';
  };

  return (
    <MainLayout>
      <div className="p-4 space-y-4">
        {/* 头部 */}
        <div>
          <h1 className="text-2xl font-bold">任务广场</h1>
          <p className="text-sm text-muted-foreground">发现和申请视频制作任务</p>
        </div>

        {/* 搜索栏 */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="搜索任务标题、描述、类型、价格、发布者..."
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            className="pl-9 pr-10"
          />
          {searchKeyword && (
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
              onClick={() => setSearchKeyword('')}
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* 筛选和排序栏 */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* 筛选按钮 */}
          <Popover open={showFilters} onOpenChange={setShowFilters}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <SlidersHorizontal className="w-4 h-4" />
                筛选
                {hasActiveFilters() && (
                  <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 flex items-center justify-center rounded-full">
                    !
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="start">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold">筛选条件</h4>
                  {hasActiveFilters() && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearFilters}
                      className="h-8 text-xs"
                    >
                      清空
                    </Button>
                  )}
                </div>

                {/* 任务类型 */}
                <div className="space-y-2">
                  <Label>任务类型</Label>
                  <Select value={selectedType} onValueChange={setSelectedType}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择类型" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部类型</SelectItem>
                      {TASK_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 价格范围 */}
                <div className="space-y-2">
                  <Label>价格范围（元）</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      placeholder="最低"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      min="0"
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      placeholder="最高"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      min="0"
                    />
                  </div>
                </div>

                {/* 截止时间 */}
                <div className="space-y-2">
                  <Label>截止时间</Label>
                  <Select value={deadlineFilter} onValueChange={setDeadlineFilter}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择时间范围" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">不限</SelectItem>
                      <SelectItem value="today">今天</SelectItem>
                      <SelectItem value="week">本周内</SelectItem>
                      <SelectItem value="month">本月内</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          {/* 排序选择 */}
          <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortOption)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="latest">最新发布</SelectItem>
              <SelectItem value="price_high">价格从高到低</SelectItem>
              <SelectItem value="price_low">价格从低到高</SelectItem>
              <SelectItem value="deadline">截止时间</SelectItem>
            </SelectContent>
          </Select>

          {/* 结果统计 */}
          <div className="ml-auto text-sm text-muted-foreground">
            共 {filteredTasks.length} 个任务
          </div>
        </div>

        {/* 活动筛选标签 */}
        {hasActiveFilters() && (
          <div className="flex items-center gap-2 flex-wrap">
            {searchKeyword && (
              <Badge variant="secondary" className="gap-1">
                关键词: {searchKeyword}
                <X
                  className="w-3 h-3 cursor-pointer"
                  onClick={() => setSearchKeyword('')}
                />
              </Badge>
            )}
            {selectedType !== 'all' && (
              <Badge variant="secondary" className="gap-1">
                类型: {selectedType}
                <X
                  className="w-3 h-3 cursor-pointer"
                  onClick={() => setSelectedType('all')}
                />
              </Badge>
            )}
            {(minPrice || maxPrice) && (
              <Badge variant="secondary" className="gap-1">
                价格: {minPrice || '0'} - {maxPrice || '∞'}
                <X
                  className="w-3 h-3 cursor-pointer"
                  onClick={() => {
                    setMinPrice('');
                    setMaxPrice('');
                  }}
                />
              </Badge>
            )}
            {deadlineFilter !== 'all' && (
              <Badge variant="secondary" className="gap-1">
                截止: {deadlineFilter === 'today' ? '今天' : deadlineFilter === 'week' ? '本周' : '本月'}
                <X
                  className="w-3 h-3 cursor-pointer"
                  onClick={() => setDeadlineFilter('all')}
                />
              </Badge>
            )}
          </div>
        )}

        {/* 任务列表 */}
        <div className="space-y-3">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <Card key={i}>
                <CardHeader>
                  <Skeleton className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800" />
                  <Skeleton className="h-4 w-1/2 bg-gray-200 dark:bg-gray-800" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-20 w-full bg-gray-200 dark:bg-gray-800" />
                </CardContent>
              </Card>
            ))
          ) : filteredTasks.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Filter className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                <p className="text-muted-foreground mb-2">
                  {hasActiveFilters() ? '没有找到符合条件的任务' : '暂无任务'}
                </p>
                {hasActiveFilters() && (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    清空筛选条件
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            filteredTasks.map((task) => (
              <Link key={task.id} to={`/tasks/${task.id}`}>
                <Card className="hover:shadow-md transition-shadow overflow-hidden">
                  <CardHeader className="p-3 pb-2 md:p-6">
                    <div className="flex items-start justify-between gap-3 w-full overflow-hidden">
                      <CardTitle className="text-sm md:text-lg font-bold truncate flex-1 min-w-0">
                        {task.title}
                      </CardTitle>
                      <div className="flex gap-1 shrink-0 items-center">
                        <Badge variant={getStatusVariant(task.status)} className="whitespace-nowrap text-[9px] md:text-xs h-5 md:h-auto">
                          {getStatusText(task.status)}
                        </Badge>
                        {task.status === 'published' && (
                          <Badge variant="secondary" className="whitespace-nowrap text-[9px] md:text-xs h-5 md:h-auto">
                            {task.applications_count}/{task.max_applications}
                          </Badge>
                        )}
                      </div>
                    </div>
                    {/* 任务类型标签 - 移动端隐藏 */}
                    {task.tags && task.tags.length > 0 && (
                      <div className="hidden md:flex flex-wrap gap-1.5 mt-2">
                        {task.tags.map((tag) => (
                          <Badge key={tag} variant="outline" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <CardDescription className="line-clamp-1 md:line-clamp-2 break-all mt-1.5 md:mt-2 text-xs md:text-sm">
                      {task.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="px-3 pb-3 md:px-6 md:pb-6 pt-0">
                    <div className="space-y-2 md:space-y-3">
                      {/* 预算和截止时间 */}
                      <div className="flex flex-wrap items-center gap-x-3 md:gap-x-4 gap-y-1 md:gap-y-2 text-xs md:text-sm">
                        <div className="flex items-center gap-1 text-primary font-semibold">
                          <DollarSign className="w-3.5 h-3.5 md:w-4 md:h-4" />
                          <span>¥{task.budget}</span>
                        </div>
                        <div className={cn(
                          "flex items-center gap-1",
                          isDeadlinePassed(task.deadline) && "text-muted-foreground",
                          isDeadlineSoon(task.deadline) && "text-destructive"
                        )}>
                          <Clock className="w-3.5 h-3.5 md:w-4 md:h-4" />
                          <span>{formatDeadlineShort(task.deadline)}</span>
                        </div>
                        {/* 显示任务消耗的额度点 */}
                        {task.quota_points_cost !== undefined && (
                          <Badge 
                            variant={task.quota_points_cost === 0 ? "default" : "secondary"}
                            className={cn("text-[9px] md:text-[10px] h-4 md:h-5 px-1 md:px-1.5", task.quota_points_cost === 0 ? "bg-green-500 hover:bg-green-600" : "")}
                          >
                            {task.quota_points_cost === 0 ? '免费' : `${task.quota_points_cost}点`}
                          </Badge>
                        )}
                      </div>

                      {/* 发布者和申请者信息 - 移动端简化 */}
                      <div className="flex items-center justify-between text-xs md:text-sm">
                        {/* 发布者信息 - 移动端只显示头像 */}
                        {task.publisher && (
                          <div 
                            className="flex items-center gap-1.5 md:gap-2"
                            onClick={(e) => e.preventDefault()}
                          >
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div>
                                    <UserCreditPopover userId={task.publisher.id} role="publisher">
                                      <div className="cursor-pointer">
                                        <Avatar className="w-5 h-5 md:w-6 md:h-6 hover:ring-2 hover:ring-primary transition-all">
                                          <AvatarImage src={task.publisher.avatar_url} />
                                          <AvatarFallback className="text-[10px] md:text-xs">
                                            <User className="w-2.5 h-2.5 md:w-3 md:h-3" />
                                          </AvatarFallback>
                                        </Avatar>
                                      </div>
                                    </UserCreditPopover>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>点击查看发布者信用</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                            <span className="hidden md:inline text-muted-foreground">
                              {formatUserDisplayName(task.publisher.nickname, task.publisher.phone)}
                            </span>
                          </div>
                        )}

                        {/* 申请者信息 */}
                        {task.status === 'published' && task.applications_count > 0 && (
                          <div className="flex items-center gap-1 md:gap-1.5 text-muted-foreground">
                            <Users className="w-3.5 h-3.5 md:w-4 md:h-4" />
                            <span>
                              {task.applications_count === task.max_applications 
                                ? `已满(${task.applications_count}/${task.max_applications})`
                                : `${task.applications_count}人`
                              }
                            </span>
                          </div>
                        )}
                      </div>

                      {/* 任务编号 - 移动端隐藏 */}
                      {task.task_number && (
                        <div className="hidden md:block text-xs text-muted-foreground pt-2 border-t">
                          编号：{task.task_number}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))
          )}
        </div>
      </div>
    </MainLayout>
  );
}
