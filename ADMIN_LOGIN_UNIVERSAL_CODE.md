# 管理员登录使用说明（开发阶段）

## 万能验证码功能

为了方便开发和测试，管理员登录接口支持万能验证码 `123456`。

### 使用方法

#### 方法一：直接使用万能验证码（推荐）

1. 访问管理员登录页面：`/admin/login`
2. 输入管理员手机号：`13881862640`
3. **直接输入验证码**：`123456`（无需点击"获取验证码"）
4. 点击"登录"

**优点**：
- 无需等待短信验证码
- 无需真实的短信服务
- 快速测试登录流程

#### 方法二：使用真实短信验证码

1. 访问管理员登录页面：`/admin/login`
2. 输入管理员手机号：`13881862640`
3. 点击"获取验证码"
4. 输入收到的短信验证码
5. 点击"登录"

**说明**：
- 需要配置短信服务API
- 验证码有效期5分钟
- 同一手机号60秒内只能发送一次

### 技术实现

#### 后端逻辑（Edge Function）

```typescript
// supabase/functions/admin-login/index.ts

// 1. 验证码验证（开发阶段支持万能验证码 123456）
const UNIVERSAL_CODE = '123456'; // 万能验证码
let isCodeValid = false;

// 检查是否是万能验证码
if (code === UNIVERSAL_CODE) {
  console.log('使用万能验证码登录');
  isCodeValid = true;
} else {
  // 调用真实的短信验证码验证接口
  const apiKey = Deno.env.get('INTEGRATIONS_API_KEY');
  const verifyResponse = await fetch(
    'https://app-8htwje2398u9-api-Xa6JZxjyqK0a-gateway.appmiaoda.com/v1/code/verify_message_code',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Gateway-Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        mobile: phone,
        sessionId: sessionId,
        code: code,
      }),
    }
  );

  const verifyResult = await verifyResponse.json();
  isCodeValid = verifyResult.status === 0;
}

// 验证码验证失败
if (!isCodeValid) {
  return new Response(
    JSON.stringify({ error: '验证码错误或已过期' }),
    { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
}
```

**逻辑说明**：
1. 首先检查验证码是否为 `123456`
2. 如果是万能验证码，直接通过验证
3. 如果不是，调用真实的短信验证码API进行验证
4. 验证通过后继续后续的登录流程

#### 前端逻辑

```typescript
// src/pages/admin/AdminLoginPage.tsx

const handleLogin = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!phone || !code) {
    toast.error('请填写完整信息');
    return;
  }

  // 如果使用万能验证码，不需要 sessionId
  if (code !== '123456' && !sessionId) {
    toast.error('请先获取验证码');
    return;
  }

  try {
    setLoading(true);
    // 使用万能验证码时，sessionId 可以是任意值
    const finalSessionId = sessionId || 'universal-code-session';
    await adminLogin(phone, code, finalSessionId);
    toast.success('登录成功');
    navigate('/admin/dashboard');
  } catch (error) {
    console.error('登录失败:', error);
    toast.error(error instanceof Error ? error.message : '登录失败');
  } finally {
    setLoading(false);
  }
};
```

**逻辑说明**：
1. 如果验证码是 `123456`，不需要 sessionId
2. 如果验证码不是 `123456`，必须先获取验证码（有 sessionId）
3. 使用万能验证码时，sessionId 使用默认值 `'universal-code-session'`

### 界面提示

登录页面底部显示：

```
仅限授权管理员登录
验证码有效期5分钟
开发阶段：可使用万能验证码 123456
```

### 安全注意事项

⚠️ **重要提醒**：

1. **仅用于开发和测试环境**
   - 万能验证码功能仅用于开发阶段
   - 生产环境必须移除或禁用此功能

2. **生产环境部署前的检查清单**
   - [ ] 移除万能验证码逻辑
   - [ ] 移除前端的万能验证码提示
   - [ ] 确保所有验证码都通过真实的短信API验证
   - [ ] 测试真实短信验证码流程

3. **如何禁用万能验证码**

   **方法一：删除万能验证码逻辑**
   ```typescript
   // 删除这部分代码
   const UNIVERSAL_CODE = '123456';
   if (code === UNIVERSAL_CODE) {
     console.log('使用万能验证码登录');
     isCodeValid = true;
   } else {
     // ...
   }
   
   // 改为直接调用真实验证码API
   const apiKey = Deno.env.get('INTEGRATIONS_API_KEY');
   const verifyResponse = await fetch(...);
   const verifyResult = await verifyResponse.json();
   const isCodeValid = verifyResult.status === 0;
   ```

   **方法二：使用环境变量控制**
   ```typescript
   const ENABLE_UNIVERSAL_CODE = Deno.env.get('ENABLE_UNIVERSAL_CODE') === 'true';
   const UNIVERSAL_CODE = '123456';
   
   if (ENABLE_UNIVERSAL_CODE && code === UNIVERSAL_CODE) {
     console.log('使用万能验证码登录');
     isCodeValid = true;
   } else {
     // 调用真实验证码API
   }
   ```

### 测试场景

#### 场景1：使用万能验证码登录

**步骤**：
1. 访问 `/admin/login`
2. 输入手机号：`13881862640`
3. 输入验证码：`123456`
4. 点击"登录"

**预期结果**：
- ✅ 登录成功
- ✅ 跳转到 `/admin/dashboard`
- ✅ localStorage 中存储了 `admin_token` 和 `admin_user`

#### 场景2：使用错误的验证码

**步骤**：
1. 访问 `/admin/login`
2. 输入手机号：`13881862640`
3. 输入验证码：`000000`（错误的验证码）
4. 点击"登录"

**预期结果**：
- ❌ 登录失败
- ❌ 提示"验证码错误或已过期"

#### 场景3：使用真实短信验证码

**步骤**：
1. 访问 `/admin/login`
2. 输入手机号：`13881862640`
3. 点击"获取验证码"
4. 输入收到的短信验证码
5. 点击"登录"

**预期结果**：
- ✅ 登录成功
- ✅ 跳转到 `/admin/dashboard`

#### 场景4：万能验证码不需要 sessionId

**步骤**：
1. 访问 `/admin/login`
2. 输入手机号：`13881862640`
3. **不点击"获取验证码"**
4. 直接输入验证码：`123456`
5. 点击"登录"

**预期结果**：
- ✅ 登录成功（无需 sessionId）
- ✅ 跳转到 `/admin/dashboard`

### 常见问题

#### Q1: 为什么使用万能验证码还是提示"请先获取验证码"？

**A**: 检查前端代码，确保验证码判断逻辑正确：

```typescript
// 正确的逻辑
if (code !== '123456' && !sessionId) {
  toast.error('请先获取验证码');
  return;
}

// 错误的逻辑（会导致万能验证码也需要 sessionId）
if (!sessionId) {
  toast.error('请先获取验证码');
  return;
}
```

#### Q2: 万能验证码登录失败，提示"验证码错误或已过期"？

**A**: 检查后端代码，确保万能验证码逻辑在真实验证码验证之前：

```typescript
// 正确的顺序
if (code === UNIVERSAL_CODE) {
  isCodeValid = true;
} else {
  // 调用真实验证码API
}

// 错误的顺序（会导致万能验证码也调用API）
const verifyResult = await fetch(...);
if (verifyResult.status === 0 || code === UNIVERSAL_CODE) {
  isCodeValid = true;
}
```

#### Q3: 如何查看是否使用了万能验证码登录？

**A**: 查看后端日志（Edge Function logs）：

```bash
# 使用万能验证码时会输出
使用万能验证码登录
```

#### Q4: 生产环境如何确保万能验证码被禁用？

**A**: 使用环境变量控制：

```typescript
// Edge Function
const ENABLE_UNIVERSAL_CODE = Deno.env.get('ENABLE_UNIVERSAL_CODE') === 'true';

if (ENABLE_UNIVERSAL_CODE && code === UNIVERSAL_CODE) {
  // 万能验证码逻辑
}
```

在生产环境中不设置 `ENABLE_UNIVERSAL_CODE` 环境变量，或设置为 `false`。

### 开发建议

1. **快速测试**：使用万能验证码 `123456` 快速测试登录流程
2. **真实测试**：定期使用真实短信验证码测试完整流程
3. **代码审查**：部署到生产环境前，确保移除或禁用万能验证码
4. **日志监控**：监控后端日志，确保生产环境没有"使用万能验证码登录"的日志

### 总结

万能验证码功能极大地方便了开发和测试，但必须在生产环境中禁用。建议使用环境变量控制此功能，确保开发和生产环境的安全性。

**开发阶段**：
- ✅ 使用万能验证码 `123456`
- ✅ 快速测试登录流程
- ✅ 无需真实短信服务

**生产环境**：
- ❌ 禁用万能验证码
- ✅ 仅使用真实短信验证码
- ✅ 确保安全性
