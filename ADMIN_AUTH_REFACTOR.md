# 管理员身份认证与权限系统重构

## 重构时间
2026-02-13

## 重构目标

解决因同一个手机号同时拥有普通用户和管理员身份导致的权限混乱问题，实现普通用户操作和管理员操作的彻底逻辑隔离。

## 核心方案

采用**双Token隔离机制**，将手机号 `13881862640` 定义为纯粹的管理员账号。

## 技术架构

### 1. 数据库设计

#### 1.1 admin_users 表

存储管理员信息，关联到普通用户表。

```sql
CREATE TABLE public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);
```

**字段说明**：
- `id`: 管理员ID（主键）
- `user_id`: 关联的普通用户ID（profiles表）
- `role`: 管理员角色
  - `super_admin`: 超级管理员（完全权限）
  - `admin`: 普通管理员（受限权限）
- `is_active`: 是否启用

**初始数据**：
```sql
INSERT INTO admin_users (user_id, role, is_active)
VALUES ('94ff622d-2645-458c-8d87-ae506f117af2', 'super_admin', true);
```

#### 1.2 admin_sessions 表

存储管理员登录会话，用于验证 admin_token。

```sql
CREATE TABLE public.admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  ip_address TEXT,
  user_agent TEXT
);
```

**字段说明**：
- `admin_user_id`: 管理员ID
- `token_hash`: Token的SHA256哈希值
- `expires_at`: Token过期时间（24小时）
- `last_used_at`: 最后使用时间
- `ip_address`: 登录IP地址
- `user_agent`: 用户代理

#### 1.3 admin_operation_logs 表

记录所有管理员操作日志（已存在，无需修改）。

### 2. Edge Functions

#### 2.1 admin-login

**路径**: `/admin-login`

**功能**: 管理员登录接口

**请求参数**:
```json
{
  "phone": "13881862640",
  "code": "123456",
  "sessionId": "uuid"
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "admin_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expires_in": 86400,
    "expires_at": 1707897600,
    "role": "super_admin",
    "user_id": "94ff622d-2645-458c-8d87-ae506f117af2"
  }
}
```

**流程**:
1. 验证短信验证码（调用短信验证码API）
2. 根据手机号查询 profiles 表获取 user_id
3. 查询 admin_users 表确认是否为管理员
4. 检查管理员是否被禁用
5. 签发 JWT admin_token（有效期24小时）
6. 计算 token 哈希并存储到 admin_sessions 表
7. 记录操作日志
8. 返回 admin_token

**JWT Payload**:
```json
{
  "sub": "admin_user_id",
  "user_id": "user_id",
  "role": "super_admin",
  "type": "admin",
  "iat": 1707811200,
  "exp": 1707897600
}
```

#### 2.2 send-sms-code

**路径**: `/send-sms-code`

**功能**: 发送短信验证码

**请求参数**:
```json
{
  "mobile": "13881862640"
}
```

**响应**:
```json
{
  "success": true,
  "data": {
    "sessionId": "uuid"
  }
}
```

#### 2.3 admin-get-users（示例）

**路径**: `/admin-get-users`

**功能**: 获取用户列表（示例接口，展示如何使用鉴权中间件）

**请求头**:
```
Authorization: Bearer <admin_token>
```

**查询参数**:
- `page`: 页码（默认1）
- `page_size`: 每页数量（默认20）
- `search`: 搜索关键词

**响应**:
```json
{
  "success": true,
  "data": {
    "users": [...],
    "pagination": {
      "page": 1,
      "page_size": 20,
      "total": 100,
      "total_pages": 5
    }
  }
}
```

**流程**:
1. 验证 admin_token（调用 verifyAdminToken）
2. 使用 service_role 权限查询数据（绕过RLS）
3. 记录操作日志
4. 返回结果

### 3. 鉴权中间件

#### 3.1 verifyAdminToken

**位置**: `supabase/functions/_shared/admin-auth.ts`

**功能**: 验证管理员Token

**流程**:
1. 检查 Authorization header
2. 验证 JWT 签名和有效期
3. 检查 token 类型是否为 'admin'
4. 计算 token 哈希并查询 admin_sessions 表
5. 检查会话是否存在且未过期
6. 更新最后使用时间
7. 验证管理员是否仍然有效
8. 返回管理员信息

**返回值**:
```typescript
interface AdminAuthResult {
  success: boolean;
  admin?: {
    admin_user_id: string;
    user_id: string;
    role: string;
  };
  error?: string;
}
```

#### 3.2 logAdminOperation

**功能**: 记录管理员操作日志

**参数**:
- `adminUserId`: 管理员用户ID
- `operationType`: 操作类型
- `targetType`: 目标类型
- `targetId`: 目标ID
- `details`: 操作详情
- `req`: 请求对象

### 4. 前端实现

#### 4.1 AdminAuthContext

**位置**: `src/contexts/AdminAuthContext.tsx`

**功能**: 管理员认证上下文

**状态**:
```typescript
interface AdminAuthContextType {
  adminToken: string | null;
  adminUser: AdminUser | null;
  isAdminAuthenticated: boolean;
  loading: boolean;
  adminLogin: (phone: string, code: string, sessionId: string) => Promise<void>;
  adminLogout: () => void;
  refreshAdminAuth: () => Promise<void>;
}
```

**存储**:
- `localStorage.admin_token`: 管理员Token
- `localStorage.admin_user`: 管理员用户信息

**与普通用户认证的隔离**:
- 完全独立的 Context
- 独立的 localStorage 键
- 独立的 Token

#### 4.2 AdminLoginPage

**位置**: `src/pages/admin/AdminLoginPage.tsx`

**功能**: 管理员登录页面

**流程**:
1. 输入手机号
2. 点击"获取验证码"（调用 send-sms-code）
3. 输入验证码
4. 点击"登录"（调用 adminLogin）
5. 登录成功后跳转到 `/admin/dashboard`

#### 4.3 AdminRouteGuard

**位置**: `src/components/admin/AdminRouteGuard.tsx`

**功能**: 管理员路由守卫

**验证逻辑**:
1. 检查 `isAdminAuthenticated`
2. 未登录则重定向到 `/admin/login`
3. 可选的角色权限检查（`requiredRole`）

#### 4.4 AdminLayout

**位置**: `src/components/admin/AdminLayout.tsx`

**更新**:
- 使用 `adminUser` 替代 `admin`
- 使用 `adminLogout` 替代 `logout`
- 显示管理员手机号和角色

## 双Token隔离机制

### 普通用户Token

**用途**: 普通用户操作（浏览任务、发布任务、申请任务等）

**签发**: Supabase Auth（手机号登录）

**存储**: `localStorage.supabase.auth.token`

**验证**: Supabase RLS（Row Level Security）

**使用场景**:
- 首页
- 任务广场
- 发布任务
- 申请任务
- 个人中心
- 钱包

### 管理员Token

**用途**: 管理员操作（用户管理、纠纷仲裁、内容审核等）

**签发**: Edge Function `admin-login`（短信验证码登录）

**存储**: `localStorage.admin_token`

**验证**: Edge Function 鉴权中间件（`verifyAdminToken`）

**使用场景**:
- 管理员仪表盘
- 用户管理
- 纠纷仲裁
- 内容审核
- 任务管理
- 提现审核

### Token隔离规则

1. **前端隔离**:
   - 普通用户界面使用普通用户Token
   - 管理后台界面使用管理员Token
   - 两者不能混用

2. **后端隔离**:
   - 普通用户接口使用 Supabase RLS 验证
   - 管理员接口使用 Edge Function 鉴权中间件验证
   - 管理员接口使用 service_role 权限（绕过RLS）

3. **登录隔离**:
   - 普通用户登录：`/login`
   - 管理员登录：`/admin/login`
   - 两者完全独立

4. **登出隔离**:
   - 普通用户登出：清除普通用户Token
   - 管理员登出：清除管理员Token
   - 互不影响

## 安全机制

### 1. Token安全

**JWT签名**:
- 使用 HMAC SHA256 算法
- 密钥：`SUPABASE_JWT_SECRET`
- 有效期：24小时

**Token存储**:
- 前端：localStorage（仅存储Token本身）
- 后端：admin_sessions 表（存储Token的SHA256哈希）

**Token验证**:
1. 验证 JWT 签名
2. 验证过期时间
3. 验证 token 类型（必须是 'admin'）
4. 验证会话是否存在（查询 admin_sessions 表）
5. 验证管理员是否仍然有效（查询 admin_users 表）

### 2. 短信验证码安全

**发送限制**:
- 同一手机号60秒内只能发送一次
- 验证码有效期5分钟

**验证流程**:
1. 前端调用 `send-sms-code` 获取 sessionId
2. 用户输入验证码
3. 前端调用 `admin-login` 传递 phone、code、sessionId
4. 后端调用短信验证码API验证
5. 验证通过后签发 admin_token

### 3. 会话管理

**会话记录**:
- 每次登录创建新的会话记录
- 记录 IP 地址和 User-Agent
- 记录最后使用时间

**会话过期**:
- Token 过期时间：24小时
- 会话记录自动失效
- 前端需要重新登录

**会话撤销**:
- 管理员登出时可选择撤销会话
- 超级管理员可以撤销其他管理员的会话

### 4. 操作日志

**记录内容**:
- 管理员ID
- 操作类型
- 目标类型和ID
- 操作详情（JSON）
- IP 地址
- User-Agent
- 操作时间

**日志用途**:
- 审计追踪
- 安全分析
- 问题排查

## 权限模型

### 角色定义

#### super_admin（超级管理员）

**权限**:
- 所有管理功能的完全访问权限
- 用户管理
- 纠纷仲裁
- 内容审核
- 任务管理
- 提现审核
- 系统配置
- 管理员管理（未来功能）

**数量**: 1人（手机号 13881862640）

#### admin（普通管理员）

**权限**:
- 受限的管理功能访问权限
- 内容审核
- 纠纷仲裁（仅查看）
- 用户管理（仅查看）

**数量**: 未来可扩展

### 权限检查

**前端**:
```typescript
// 路由守卫
<AdminRouteGuard requiredRole="super_admin">
  <AdminUsersPage />
</AdminRouteGuard>

// 组件内
const { adminUser } = useAdminAuth();
if (adminUser?.role === 'super_admin') {
  // 显示超级管理员功能
}
```

**后端**:
```typescript
// Edge Function 中
const authResult = await verifyAdminToken(authHeader);
if (!authResult.success) {
  return new Response(JSON.stringify({ error: authResult.error }), { status: 401 });
}

const admin = authResult.admin!;
if (admin.role !== 'super_admin') {
  return new Response(JSON.stringify({ error: '权限不足' }), { status: 403 });
}
```

## 迁移指南

### 现有管理员接口改造

#### 1. 识别管理员接口

所有需要管理员权限的接口，路径应以 `/api/admin/` 开头。

#### 2. 改造为 Edge Function

**旧方式**（直接调用 Supabase RPC）:
```typescript
const { data, error } = await supabase.rpc('get_users_list', {
  p_admin_id: adminId,
  p_page: page,
  p_page_size: pageSize,
});
```

**新方式**（调用 Edge Function）:
```typescript
const { data, error } = await supabase.functions.invoke('admin-get-users', {
  body: { page, page_size: pageSize },
  headers: {
    Authorization: `Bearer ${adminToken}`,
  },
});
```

#### 3. Edge Function 模板

```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { verifyAdminToken, logAdminOperation } from '../_shared/admin-auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // 1. 验证管理员Token
    const authHeader = req.headers.get('Authorization');
    const authResult = await verifyAdminToken(authHeader);

    if (!authResult.success) {
      return new Response(
        JSON.stringify({ error: authResult.error }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const admin = authResult.admin!;

    // 2. 初始化 Supabase 客户端（service_role 权限）
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // 3. 业务逻辑（使用 service_role 权限，绕过RLS）
    const { data, error } = await supabase
      .from('your_table')
      .select('*');

    if (error) {
      throw error;
    }

    // 4. 记录操作日志
    await logAdminOperation(
      admin.user_id,
      'your_operation_type',
      'your_target_type',
      null,
      { /* details */ },
      req
    );

    // 5. 返回结果
    return new Response(
      JSON.stringify({ success: true, data }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('操作失败:', error);
    return new Response(
      JSON.stringify({ error: '服务器内部错误', details: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
```

### 前端调用示例

```typescript
import { useAdminAuth } from '@/contexts/AdminAuthContext';
import { supabase } from '@/db/supabase';

function AdminComponent() {
  const { adminToken, isAdminAuthenticated } = useAdminAuth();

  const fetchData = async () => {
    if (!isAdminAuthenticated) {
      console.error('未登录');
      return;
    }

    const { data, error } = await supabase.functions.invoke('admin-your-function', {
      body: { /* params */ },
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });

    if (error) {
      const errorMsg = await error?.context?.text?.();
      console.error('请求失败:', errorMsg || error.message);
      return;
    }

    if (!data?.success) {
      console.error('操作失败:', data?.error);
      return;
    }

    // 处理数据
    console.log('数据:', data.data);
  };

  return (
    <div>
      <button onClick={fetchData}>获取数据</button>
    </div>
  );
}
```

## 测试验证

### 1. 管理员登录测试

**测试步骤**:
1. 访问 `/admin/login`
2. 输入手机号 `13881862640`
3. 点击"获取验证码"
4. 输入验证码
5. 点击"登录"

**预期结果**:
- 验证码发送成功
- 登录成功
- 跳转到 `/admin/dashboard`
- localStorage 中存储了 `admin_token` 和 `admin_user`

### 2. Token验证测试

**测试步骤**:
1. 登录成功后
2. 访问任意管理员页面（如 `/admin/users`）
3. 打开浏览器开发者工具
4. 查看网络请求

**预期结果**:
- 请求头包含 `Authorization: Bearer <admin_token>`
- 请求成功返回数据
- 未登录时自动重定向到 `/admin/login`

### 3. 权限隔离测试

**测试步骤**:
1. 以普通用户身份登录（`/login`）
2. 尝试访问管理员页面（`/admin/dashboard`）

**预期结果**:
- 自动重定向到 `/admin/login`
- 普通用户Token不能访问管理员接口

**测试步骤**:
1. 以管理员身份登录（`/admin/login`）
2. 访问普通用户页面（`/tasks`）

**预期结果**:
- 可以正常访问
- 但使用的是管理员Token，不是普通用户Token

### 4. 登出测试

**测试步骤**:
1. 管理员登录成功
2. 点击"退出"按钮
3. 确认退出

**预期结果**:
- localStorage 中的 `admin_token` 和 `admin_user` 被清除
- 自动跳转到 `/admin/login`
- 再次访问管理员页面时需要重新登录

### 5. Token过期测试

**测试步骤**:
1. 管理员登录成功
2. 等待24小时（或手动修改 Token 的过期时间）
3. 访问管理员页面

**预期结果**:
- Token验证失败
- 返回401错误
- 前端自动跳转到 `/admin/login`

## 注意事项

### 1. 安全注意事项

**不要在前端存储敏感信息**:
- ❌ 不要存储密码
- ❌ 不要存储完整的用户信息
- ✅ 只存储 Token 和必要的用户标识

**Token传输**:
- ✅ 使用 HTTPS
- ✅ 使用 Authorization header
- ❌ 不要在 URL 中传递 Token

**Token存储**:
- ✅ 使用 localStorage（Web应用）
- ✅ 使用 SecureStorage（移动应用）
- ❌ 不要使用 Cookie（容易受到CSRF攻击）

### 2. 性能注意事项

**Token验证**:
- 每次请求都需要验证 Token
- 验证过程包括：JWT验证、数据库查询
- 建议：使用缓存减少数据库查询

**会话管理**:
- 定期清理过期的会话记录
- 建议：使用定时任务每天清理一次

### 3. 用户体验注意事项

**Token过期处理**:
- 前端应该监听401错误
- 自动跳转到登录页
- 提示用户"登录已过期，请重新登录"

**加载状态**:
- 验证 Token 时显示加载状态
- 避免页面闪烁

**错误提示**:
- 提供友好的错误提示
- 区分不同的错误类型（验证码错误、Token过期、权限不足等）

## 未来扩展

### 1. 多管理员支持

**需求**:
- 添加更多管理员
- 不同管理员有不同的权限

**实现**:
1. 在 admin_users 表中添加更多记录
2. 定义更细粒度的权限（如：`permissions` 字段）
3. 在 Edge Function 中检查权限

### 2. 管理员管理界面

**需求**:
- 超级管理员可以添加/删除/编辑管理员
- 查看管理员列表
- 查看管理员操作日志

**实现**:
1. 创建管理员管理页面
2. 创建相应的 Edge Functions
3. 只有超级管理员可以访问

### 3. 会话管理界面

**需求**:
- 查看当前活跃的会话
- 撤销特定的会话
- 查看会话历史

**实现**:
1. 创建会话管理页面
2. 显示 admin_sessions 表的数据
3. 提供撤销会话的功能

### 4. 双因素认证（2FA）

**需求**:
- 除了短信验证码，还需要其他验证方式
- 如：TOTP（Time-based One-Time Password）

**实现**:
1. 在 admin_users 表中添加 `totp_secret` 字段
2. 管理员首次登录时设置 TOTP
3. 登录时需要输入 TOTP 验证码

### 5. IP白名单

**需求**:
- 限制管理员只能从特定IP登录
- 提高安全性

**实现**:
1. 在 admin_users 表中添加 `allowed_ips` 字段（数组）
2. 在 admin-login 中检查请求IP
3. 只允许白名单IP登录

## 总结

通过这次重构，我们实现了：

1. ✅ **双Token隔离机制**：普通用户Token和管理员Token完全分离
2. ✅ **独立的管理员认证系统**：基于短信验证码的管理员登录
3. ✅ **安全的Token验证**：JWT + 会话管理 + 数据库验证
4. ✅ **完整的操作日志**：记录所有管理员操作
5. ✅ **清晰的权限模型**：super_admin 和 admin 角色
6. ✅ **前后端完全隔离**：前端使用 AdminAuthContext，后端使用 Edge Function 鉴权

**核心优势**：
- 🔒 **安全性**：管理员操作和普通用户操作完全隔离，避免权限混乱
- 🚀 **可扩展性**：易于添加更多管理员和权限
- 📝 **可追溯性**：完整的操作日志，便于审计
- 🎯 **易维护性**：清晰的架构，易于理解和维护

**关键要点**：
- 管理员登录使用独立的 `/admin/login` 页面
- 管理员Token存储在独立的 localStorage 键中
- 所有管理员接口通过 Edge Function 实现
- 使用 service_role 权限绕过 RLS
- 每次请求都验证 Token 的有效性
- 记录所有管理员操作日志
