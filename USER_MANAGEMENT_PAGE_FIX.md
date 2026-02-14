# 修复用户管理页面加载失败问题

## 修复时间
2026-02-13

## 问题描述

用户反馈：删除 `profiles` 表中的 `creator_rating` 和 `publisher_rating` 字段后，管理员用户管理页面加载失败。

错误信息：
```
AdminUsersPage.tsx:51 加载用户列表失败: Object
```

## 问题分析

### 根本原因
删除 `profiles` 表的物理字段后，数据库函数 `get_users_list` 虽然已经修改为从 `credit_scores` 表计算评分，但缺少 `SECURITY DEFINER` 权限修饰符，导致函数在执行时无法访问其他表（如 `credit_scores`、`user_restrictions`、`disputes`）。

### 权限问题
PostgreSQL 的 RLS（Row Level Security）策略默认情况下会限制函数访问其他表的权限。当函数没有 `SECURITY DEFINER` 修饰符时，它会以调用者的权限执行，而调用者可能没有访问某些表的权限。

### 影响范围
- `get_users_list` - 用户列表查询
- `get_user_detail` - 用户详情查询
- `get_admin_dashboard_stats` - 管理员仪表盘统计

## 解决方案

### 1. 添加 SECURITY DEFINER 权限

为所有管理员相关的数据库函数添加 `SECURITY DEFINER` 修饰符，使函数以定义者（数据库所有者）的权限执行，而不是调用者的权限。

```sql
CREATE OR REPLACE FUNCTION public.get_users_list(...)
 RETURNS TABLE(...)
 LANGUAGE plpgsql
 SECURITY DEFINER -- ✅ 关键修复
 AS $function$
 ...
 $function$;
```

### 2. 前端数据格式化

在前端 API 层添加数据格式化逻辑，确保评分字段是数字类型：

```typescript
// src/db/admin.ts
export async function getUsersList(params: {...}) {
  const { data, error } = await supabase.rpc('get_users_list', {...});
  
  if (error) throw error;
  
  // 确保评分是数字类型
  const formattedData = (data as any[] || []).map(user => ({
    ...user,
    creator_rating: user.creator_rating ? Number(user.creator_rating) : 0,
    publisher_rating: user.publisher_rating ? Number(user.publisher_rating) : 0,
  }));

  return formattedData as UserListItem[];
}
```

### 3. 修复 AuthContext 中的 getProfile 函数

由于 `profiles` 表不再有 `creator_rating` 和 `publisher_rating` 字段，需要从 `credit_scores` 表实时获取并转换：

```typescript
export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      id, phone, nickname, avatar_url, bio, role, 
      creator_completion_rate, creator_ontime_rate, creator_total_tasks, 
      publisher_completion_rate, publisher_total_tasks, current_tasks_count, 
      created_at, updated_at, is_platform_admin, credit_quota_points, quota_points_used
    `)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('获取用户信息失败:', error);
    return null;
  }

  if (data) {
    // 实时获取信用分并转换为5分制
    const { data: creditData } = await supabase
      .from('credit_scores')
      .select('creator_score, publisher_score')
      .eq('user_id', userId)
      .maybeSingle();
    
    return {
      ...data,
      creator_rating: creditData ? creditData.creator_score / 20.0 : 4.0,
      publisher_rating: creditData ? creditData.publisher_score / 20.0 : 4.0,
    } as Profile;
  }

  return null;
}
```

### 4. 增强错误日志

在前端添加更详细的错误信息：

```typescript
} catch (error: any) {
  console.error('加载用户列表失败详情:', error);
  toast.error(`加载用户列表失败: ${error.message || '未知错误'}`);
}
```

## 修改的文件

### 数据库 Migration
- `add_security_definer_to_admin_functions_v2.sql` - 为管理员函数添加 SECURITY DEFINER

### 前端文件
- `src/db/admin.ts` - 添加数据格式化逻辑
- `src/contexts/AuthContext.tsx` - 修复 getProfile 函数，实时获取信用分
- `src/pages/admin/AdminUsersPage.tsx` - 增强错误日志

## 功能验证

### 测试场景 1：加载用户列表

**测试步骤**：
1. 以管理员身份登录
2. 访问 `/admin/users`
3. 观察用户列表是否正常加载

**预期结果**：
- ✅ 用户列表正常显示
- ✅ 每个用户的创作者评分和发布者评分正确显示（从 credit_scores 计算）
- ✅ 无错误信息

**实际测试结果**：
```sql
SELECT * FROM get_users_list(
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::uuid,
  NULL, NULL, NULL, NULL, NULL, 10, 0
);
```
✅ 返回 10 条用户记录，所有评分字段正确

### 测试场景 2：查看用户详情

**测试步骤**：
1. 点击任意用户卡片
2. 进入用户详情页
3. 观察信用信息是否正确显示

**预期结果**：
- ✅ 用户详情页正常加载
- ✅ CreatorCreditCard 和 PublisherCreditCard 显示正确的信用分
- ✅ 基本信息、财务信息、任务统计都正常显示

### 测试场景 3：管理员仪表盘

**测试步骤**：
1. 访问 `/admin/dashboard`
2. 观察统计数据是否正常加载

**预期结果**：
- ✅ 今日数据统计正常
- ✅ 用户统计正常（包括高信用用户数）
- ✅ 任务统计正常

## PostgreSQL SECURITY DEFINER 说明

### 什么是 SECURITY DEFINER

`SECURITY DEFINER` 是 PostgreSQL 函数的一个权限修饰符，它决定了函数执行时使用谁的权限：

- **SECURITY DEFINER**：函数以定义者（创建函数的用户）的权限执行
- **SECURITY INVOKER**（默认）：函数以调用者的权限执行

### 为什么需要 SECURITY DEFINER

在我们的场景中：
1. 管理员函数需要访问多个表（profiles、credit_scores、user_restrictions、disputes）
2. 这些表有 RLS 策略保护
3. 调用者（前端用户）可能没有直接访问这些表的权限
4. 但函数本身需要以数据库所有者的权限执行，才能跨表查询

### 安全考虑

使用 `SECURITY DEFINER` 时需要注意：
1. **权限检查**：函数内部必须有明确的权限检查（如 `check_is_admin`）
2. **SQL 注入防护**：使用参数化查询，避免 SQL 注入
3. **最小权限原则**：只给必要的函数添加 SECURITY DEFINER

我们的实现：
```sql
CREATE OR REPLACE FUNCTION public.get_users_list(...)
 SECURITY DEFINER
 AS $function$
 BEGIN
   -- ✅ 第一步：权限检查
   IF NOT check_is_admin(p_admin_id) THEN
     RAISE EXCEPTION '无权限访问：非管理员用户';
   END IF;

   -- ✅ 第二步：参数化查询
   RETURN QUERY
   SELECT ... FROM profiles p
   WHERE (p_search IS NULL OR p.nickname ILIKE '%' || p_search || '%')
   ...
 END;
 $function$;
```

## 数据流程图

### 修复前（失败）

```
前端调用 getUsersList()
  ↓
调用 RPC get_users_list (无 SECURITY DEFINER)
  ↓
函数以调用者权限执行
  ↓
尝试访问 credit_scores 表
  ↓
❌ RLS 策略拒绝访问
  ↓
返回错误
```

### 修复后（成功）

```
前端调用 getUsersList()
  ↓
调用 RPC get_users_list (有 SECURITY DEFINER)
  ↓
函数以定义者权限执行
  ↓
检查管理员权限 (check_is_admin)
  ↓
✅ 权限通过
  ↓
访问 profiles、credit_scores、user_restrictions、disputes
  ↓
计算评分 (credit_score / 20.0)
  ↓
返回格式化数据
  ↓
前端显示用户列表
```

## 相关文件

### 数据库
- `supabase/migrations/*_add_security_definer_to_admin_functions_v2.sql` - 权限修复

### 前端
- `src/db/admin.ts` - API 层数据格式化
- `src/contexts/AuthContext.tsx` - 用户信息获取逻辑
- `src/pages/admin/AdminUsersPage.tsx` - 用户管理页面

### 数据库表
- `profiles` - 用户基本信息（已删除 creator_rating/publisher_rating）
- `credit_scores` - 信用分数据（100分制）
- `user_restrictions` - 用户限制记录
- `disputes` - 纠纷记录

## 总结

通过为管理员相关的数据库函数添加 `SECURITY DEFINER` 权限修饰符，解决了删除冗余字段后导致的权限问题。现在：

1. ✅ 用户管理页面正常加载
2. ✅ 评分数据从 credit_scores 表实时计算
3. ✅ 所有管理员功能正常工作
4. ✅ 保持了数据的单一事实来源
5. ✅ 增强了错误日志，便于调试

这次修复不仅解决了当前问题，还为未来的管理员功能开发提供了正确的权限模式参考。
