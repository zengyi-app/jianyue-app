/**
 * 用户管理系统 - 列表页
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '@/components/admin/AdminLayout';
import { getUsersList } from '@/db/admin';
import type { UserListItem } from '@/db/admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { User, Search, AlertCircle, ArrowRight, Shield, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';

export default function AdminUsersPage() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [restrictionFilter, setRestrictionFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  useEffect(() => {
    loadUsers();
  }, [roleFilter, restrictionFilter, currentPage]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const data = await getUsersList({
        search: searchKeyword || undefined,
        role: roleFilter === 'all' ? undefined : roleFilter,
        hasRestrictions: restrictionFilter === 'all' ? undefined : restrictionFilter === 'restricted',
        limit: pageSize,
        offset: (currentPage - 1) * pageSize,
      });
      setUsers(data);
    } catch (error: any) {
      console.error('加载用户列表失败详情:', error);
      toast.error(`加载用户列表失败: ${error.message || '未知错误'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setCurrentPage(1);
    loadUsers();
  };

  const getRoleText = (role: string) => {
    switch (role) {
      case 'both':
        return '双重身份';
      case 'publisher':
        return '发布者';
      case 'creator':
        return '创作者';
      default:
        return role;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'both':
        return 'default';
      case 'publisher':
        return 'secondary';
      case 'creator':
        return 'outline';
      default:
        return 'secondary';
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

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 页面标题 */}
        <div>
          <h1 className="text-3xl font-bold">用户管理</h1>
          <p className="text-muted-foreground mt-2">管理平台用户，处理违规行为</p>
        </div>

        {/* 搜索和筛选 */}
        <Card>
          <CardHeader>
            <CardTitle>搜索用户</CardTitle>
            <CardDescription>支持搜索用户ID、昵称、手机号</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="输入关键词搜索..."
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="w-full sm:w-40">
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="用户角色" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部角色</SelectItem>
                    <SelectItem value="both">双重身份</SelectItem>
                    <SelectItem value="publisher">发布者</SelectItem>
                    <SelectItem value="creator">创作者</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-full sm:w-40">
                <Select value={restrictionFilter} onValueChange={setRestrictionFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="限制状态" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value="restricted">已限制</SelectItem>
                    <SelectItem value="normal">正常</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleSearch}>
                <Search className="w-4 h-4 mr-2" />
                搜索
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 统计卡片 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总用户数</p>
                  <p className="text-2xl font-bold">{users.length}</p>
                </div>
                <User className="w-8 h-8 text-primary" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">已限制用户</p>
                  <p className="text-2xl font-bold text-destructive">
                    {users.filter((u) => u.has_active_restrictions).length}
                  </p>
                </div>
                <ShieldAlert className="w-8 h-8 text-destructive" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">有纠纷记录</p>
                  <p className="text-2xl font-bold">
                    {users.filter((u) => u.total_disputes > 0).length}
                  </p>
                </div>
                <AlertCircle className="w-8 h-8 text-primary" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">高信用用户</p>
                  <p className="text-2xl font-bold text-green-600">
                    {users.filter((u) => u.creator_rating >= 4.0).length}
                  </p>
                </div>
                <Shield className="w-8 h-8 text-green-600" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 用户列表 */}
        <Card>
          <CardHeader>
            <CardTitle>用户列表</CardTitle>
            <CardDescription>点击用户查看详情</CardDescription>
          </CardHeader>
          <CardContent>
            {users.length > 0 ? (
              <div className="space-y-4">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="border rounded-lg p-4 hover:bg-muted/50 transition-colors cursor-pointer"
                    onClick={() => navigate(`/admin/users/${user.id}`)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        {/* 头像 */}
                        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                          {user.avatar_url ? (
                            <img
                              src={user.avatar_url}
                              alt={user.nickname}
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-muted-foreground" />
                          )}
                        </div>

                        {/* 用户信息 */}
                        <div className="flex-1 space-y-2">
                          {/* 昵称和角色 */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-medium">{user.nickname || '未设置昵称'}</h3>
                            <Badge variant={getRoleColor(user.role)}>
                              {getRoleText(user.role)}
                            </Badge>
                            {user.has_active_restrictions && (
                              <Badge variant="destructive">已限制</Badge>
                            )}
                          </div>

                          {/* 详细信息 */}
                          <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                            <span>手机: {user.phone}</span>
                            <span>
                              创作者评分: {user.creator_rating?.toFixed(1) || '0.0'} / 5.0
                            </span>
                            <span>完成任务: {user.creator_total_tasks || 0} 个</span>
                            {user.total_disputes > 0 && (
                              <span className="text-destructive">
                                纠纷: {user.total_disputes} 次
                              </span>
                            )}
                          </div>

                          {/* 注册时间 */}
                          <div className="text-sm text-muted-foreground">
                            注册于{' '}
                            {formatDistanceToNow(new Date(user.created_at), {
                              addSuffix: true,
                              locale: zhCN,
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 查看按钮 */}
                      <Button variant="ghost" size="icon">
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <User className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">暂无用户数据</p>
                <p className="text-sm text-muted-foreground mt-2">
                  当前筛选条件下没有找到用户记录
                </p>
              </div>
            )}

            {/* 分页 */}
            {users.length >= pageSize && (
              <div className="flex items-center justify-between mt-6 pt-6 border-t">
                <Button
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  上一页
                </Button>
                <span className="text-sm text-muted-foreground">第 {currentPage} 页</span>
                <Button
                  variant="outline"
                  onClick={() => setCurrentPage((p) => p + 1)}
                  disabled={users.length < pageSize}
                >
                  下一页
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
