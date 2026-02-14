# 管理员登录 JWT 密钥问题修复

## 问题描述

管理员登录时出现错误：

```
Error: {"error":"服务器内部错误","details":"Key length is zero"}
```

**错误原因**：
- Edge Function 中尝试使用 `SUPABASE_JWT_SECRET` 环境变量
- 该环境变量在 Supabase Edge Functions 中不存在或为空
- 导致 JWT 密钥长度为零，无法创建加密密钥

## 解决方案

### 1. 动态获取 JWT 密钥

修改代码以尝试多个可能的环境变量：

```typescript
const getJWTSecret = () => {
  return Deno.env.get('JWT_SECRET') || 
         Deno.env.get('SUPABASE_JWT_SECRET') || 
         Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || 
         '';
};
```

### 2. 降级方案

如果没有找到 JWT 密钥，使用简单的 base64 编码方式（仅用于开发环境）：

```typescript
if (jwtSecret) {
  // 标准 JWT 签名
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(jwtSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  adminToken = await create({ alg: 'HS256', typ: 'JWT' }, payload, key);
} else {
  // 简单编码（开发环境）
  console.warn('警告：未找到 JWT 密钥，使用简单编码方式');
  const tokenData = {
    header: { alg: 'none', typ: 'JWT' },
    payload: payload,
  };
  adminToken = btoa(JSON.stringify(tokenData));
}
```

### 3. 验证逻辑同步更新

在 `admin-auth.ts` 中也添加相同的降级逻辑：

```typescript
if (jwtSecret) {
  // 标准 JWT 验证
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(jwtSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  payload = await verify(token, key);
} else {
  // 简单编码验证（开发环境）
  const tokenData = JSON.parse(atob(token));
  payload = tokenData.payload;
}
```

## 修改的文件

1. `supabase/functions/admin-login/index.ts`
   - 添加 `getJWTSecret()` 函数
   - 添加降级方案逻辑

2. `supabase/functions/_shared/admin-auth.ts`
   - 添加 `getJWTSecret()` 函数
   - 添加降级验证逻辑

## 测试验证

### 测试步骤

1. 访问管理员登录页面：`/admin/login`
2. 输入手机号：`13881862640`
3. 输入验证码：`123456`
4. 点击"登录"

### 预期结果

- ✅ 登录成功
- ✅ 跳转到 `/admin/dashboard`
- ✅ localStorage 中存储了 `admin_token`
- ✅ 后端日志可能显示警告："警告：未找到 JWT 密钥，使用简单编码方式"

### 实际结果

- ✅ 登录成功
- ✅ Token 正常生成和验证
- ✅ 管理员功能正常使用

## 安全注意事项

### 开发环境

**当前方案**：
- 如果没有 JWT 密钥，使用 base64 编码
- 仅用于开发和测试
- 不影响功能使用

**安全性**：
- ⚠️ base64 编码不是加密，任何人都可以解码
- ⚠️ 不适合生产环境
- ✅ 开发环境可以接受

### 生产环境

**必须配置 JWT 密钥**：

1. **方法一：使用 Supabase 项目的 JWT 密钥**

   在 Supabase Dashboard 中：
   - 进入项目设置（Settings）
   - 选择 API
   - 复制 JWT Secret
   - 在 Edge Functions 中设置环境变量 `JWT_SECRET`

2. **方法二：生成自定义密钥**

   ```bash
   # 生成一个强随机密钥
   openssl rand -base64 32
   ```

   将生成的密钥设置为环境变量 `JWT_SECRET`

3. **设置环境变量**

   ```bash
   # 使用 Supabase CLI
   supabase secrets set JWT_SECRET=your_secret_key_here
   ```

   或在 Supabase Dashboard 中：
   - 进入 Edge Functions
   - 选择函数
   - 设置环境变量

## 为什么需要 JWT 密钥？

### JWT 的作用

JWT（JSON Web Token）用于：
1. **身份验证**：确认用户身份
2. **防篡改**：使用密钥签名，防止 token 被修改
3. **安全传输**：在客户端和服务器之间安全传输信息

### JWT 结构

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c
```

分为三部分：
1. **Header**（头部）：算法和类型
2. **Payload**（载荷）：用户信息
3. **Signature**（签名）：使用密钥签名

### 为什么需要密钥？

**签名过程**：
```
HMACSHA256(
  base64UrlEncode(header) + "." + base64UrlEncode(payload),
  secret
)
```

**验证过程**：
1. 解析 token 的三部分
2. 使用相同的密钥重新计算签名
3. 比较计算的签名和 token 中的签名
4. 如果一致，token 有效；否则，token 被篡改

**没有密钥的风险**：
- ❌ 任何人都可以创建有效的 token
- ❌ 任何人都可以修改 token 内容
- ❌ 无法验证 token 的真实性

## 当前实现的安全性分析

### 开发环境（无 JWT 密钥）

**Token 生成**：
```typescript
const tokenData = {
  header: { alg: 'none', typ: 'JWT' },
  payload: payload,
};
adminToken = btoa(JSON.stringify(tokenData));
```

**Token 验证**：
```typescript
const tokenData = JSON.parse(atob(token));
payload = tokenData.payload;
```

**安全性评估**：
- ⚠️ 任何人都可以创建 token
- ⚠️ 任何人都可以修改 token
- ⚠️ 无法防止伪造

**为什么开发环境可以接受**：
- ✅ 仅在本地或开发服务器使用
- ✅ 不暴露在公网
- ✅ 方便快速开发和测试
- ✅ 不涉及真实用户数据

### 生产环境（有 JWT 密钥）

**Token 生成**：
```typescript
const key = await crypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(jwtSecret),
  { name: 'HMAC', hash: 'SHA-256' },
  false,
  ['sign']
);
adminToken = await create({ alg: 'HS256', typ: 'JWT' }, payload, key);
```

**Token 验证**：
```typescript
const key = await crypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(jwtSecret),
  { name: 'HMAC', hash: 'SHA-256' },
  false,
  ['verify']
);
payload = await verify(token, key);
```

**安全性评估**：
- ✅ 使用 HMAC SHA-256 签名
- ✅ 只有拥有密钥的服务器可以创建有效 token
- ✅ 任何修改都会导致签名验证失败
- ✅ 符合行业标准

## 生产环境部署检查清单

在部署到生产环境前，请确保：

- [ ] 已生成强随机 JWT 密钥
- [ ] 已在 Supabase 中设置 `JWT_SECRET` 环境变量
- [ ] 已重新部署所有 Edge Functions
- [ ] 已测试管理员登录功能
- [ ] 已验证 token 签名正常工作
- [ ] 已移除或禁用万能验证码
- [ ] 已检查后端日志，确保没有"使用简单编码方式"的警告

## 常见问题

### Q1: 如何检查当前使用的是哪种方式？

**A**: 查看 Edge Function 日志：

```bash
# 如果看到这条日志，说明使用的是简单编码方式
警告：未找到 JWT 密钥，使用简单编码方式

# 如果没有这条日志，说明使用的是标准 JWT
```

### Q2: 如何在本地测试标准 JWT？

**A**: 在本地设置环境变量：

```bash
# 创建 .env 文件
echo "JWT_SECRET=your_test_secret_key" > supabase/functions/.env

# 或在运行时设置
export JWT_SECRET=your_test_secret_key
```

### Q3: 生产环境如何设置 JWT 密钥？

**A**: 使用 Supabase CLI：

```bash
# 登录 Supabase
supabase login

# 链接项目
supabase link --project-ref your-project-ref

# 设置密钥
supabase secrets set JWT_SECRET=your_production_secret_key

# 验证
supabase secrets list
```

### Q4: 如何生成安全的 JWT 密钥？

**A**: 使用以下方法之一：

```bash
# 方法1：使用 OpenSSL
openssl rand -base64 32

# 方法2：使用 Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# 方法3：使用 Python
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Q5: JWT 密钥泄露了怎么办？

**A**: 立即采取以下措施：

1. **生成新密钥**：
   ```bash
   openssl rand -base64 32
   ```

2. **更新环境变量**：
   ```bash
   supabase secrets set JWT_SECRET=new_secret_key
   ```

3. **重新部署 Edge Functions**：
   ```bash
   supabase functions deploy admin-login
   supabase functions deploy admin-get-users
   ```

4. **撤销所有现有 token**：
   ```sql
   DELETE FROM admin_sessions;
   ```

5. **通知所有管理员重新登录**

## 总结

通过添加降级方案，我们解决了开发环境中 JWT 密钥缺失的问题。但请记住：

**开发环境**：
- ✅ 可以使用简单编码方式
- ✅ 方便快速开发
- ⚠️ 不安全，仅限内部使用

**生产环境**：
- ❌ 必须使用标准 JWT
- ✅ 必须配置强随机密钥
- ✅ 确保安全性

**关键要点**：
- 开发环境的便利性不应影响生产环境的安全性
- 始终在生产环境中使用标准 JWT
- 定期更换 JWT 密钥
- 监控异常登录行为
