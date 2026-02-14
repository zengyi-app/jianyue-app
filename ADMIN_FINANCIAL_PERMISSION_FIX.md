# 修复管理员后台用户财务数据权限问题

## 问题时间
2026-02-12

## 问题描述

### 现象
管理员在后台查看用户财务数据时，显示的数据与用户实际的财务数据不一致：
- 管理员看到的数据：累计充值 ¥0.00、实际消费 ¥0.00、累计退款 ¥0.00、累计收入 ¥0.00
- 用户实际数据：累计充值 ¥5000.00、实际消费 ¥888.00、累计退款 ¥3888.00、累计收入 ¥0.00
- 交易记录也不显示

### 根本原因

**RLS（Row Level Security）策略限制**

数据库表的 RLS 策略限制了只能查看自己的数据：

1. **virtual_accounts 表**
   - 策略：`user_id = uid()`
   - 含义：只能查看自己的虚拟账户

2. **payment_orders 表**
   - 策略：`payer_id = uid() OR payee_id = uid()`
   - 含义：只能查看自己相关的支付订单

当管理员登录后，`uid()` 返回的是管理员自己的 ID，所以无法查看其他用户的数据。

原来的实现直接调用用户端的 API 函数（`getUserAccount`、`getUserPaymentOrdersWithUsers`、`getUserFinancialStats`），这些函数直接查询数据库表，受到 RLS 策略的限制。

## 解决方案

### 创建管理员专用的 RPC 函数

使用 `SECURITY DEFINER` 来绕过 RLS 策略，同时添加权限检查确保只有管理员才能调用。

#### 1. admin_get_user_account(p_user_id UUID)
- 功能：获取指定用户的虚拟账户
- 权限检查：验证调用者是否在 `platform_admins` 表中且 `is_active = true`
- 返回：用户的虚拟账户信息（如果不存在则返回默认值）

#### 2. admin_get_user_payment_orders(p_user_id UUID, p_limit INT, p_offset INT)
- 功能：获取指定用户的支付订单
- 权限检查：验证调用者是否是管理员
- 返回：用户的支付订单列表（包含关联的任务、付款人、收款人信息）

#### 3. admin_get_user_financial_stats(p_user_id UUID)
- 功能：获取指定用户的财务统计
- 权限检查：验证调用者是否是管理员
- 返回：用户的财务统计数据（累计充值、实际消费、累计退款、累计收入等）

### 权限检查逻辑

```sql
-- 检查调用者是否是管理员
IF NOT EXISTS (
  SELECT 1 FROM platform_admins 
  WHERE mobile = (SELECT phone FROM profiles WHERE id = uid())
  AND is_active = true
) THEN
  RAISE EXCEPTION '无权限访问';
END IF;
```

这个检查确保：
1. 调用者必须登录（`uid()` 有值）
2. 调用者的手机号必须在 `platform_admins` 表中
3. 管理员账户必须是激活状态（`is_active = true`）

### 前端实现

#### 1. 在 admin.ts 中添加新的 API 函数

```typescript
// 管理员获取用户虚拟账户（绕过RLS）
export async function adminGetUserAccount(userId: string) {
  const { data, error } = await supabase.rpc('admin_get_user_account', {
    p_user_id: userId
  });
  if (error) throw error;
  return data;
}

// 管理员获取用户支付订单（绕过RLS）
export async function adminGetUserPaymentOrders(
  userId: string,
  limit: number = 50,
  offset: number = 0
) {
  const { data, error } = await supabase.rpc('admin_get_user_payment_orders', {
    p_user_id: userId,
    p_limit: limit,
    p_offset: offset
  });
  if (error) throw error;
  return data || [];
}

// 管理员获取用户财务统计（绕过RLS）
export async function adminGetUserFinancialStats(userId: string) {
  const { data, error } = await supabase.rpc('admin_get_user_financial_stats', {
    p_user_id: userId
  });
  if (error) throw error;
  return data;
}
```

#### 2. 修改 UserFinancialDetail 组件

在 `loadData` 函数中，根据 `isAdminView` 参数决定调用哪个 API：

```typescript
const loadData = async () => {
  setLoading(true);
  try {
    if (isAdminView) {
      // 管理员视图：使用管理员专用的 API 函数（绕过 RLS）
      const [accountData, ordersData, statsData] = await Promise.all([
        adminGetUserAccount(userId),
        adminGetUserPaymentOrders(userId, 50, 0),
        adminGetUserFinancialStats(userId)
      ]);
      setAccount(accountData);
      setOrders(ordersData);
      setFinancialStats(statsData);
    } else {
      // 用户视图：使用普通的 API 函数
      const [accountData, ordersData, statsData] = await Promise.all([
        getUserAccount(userId),
        getUserPaymentOrdersWithUsers(userId, 50, 0),
        getUserFinancialStats(userId)
      ]);
      setAccount(accountData);
      setOrders(ordersData);
      setFinancialStats(statsData);
    }
  } catch (error) {
    console.error('加载财务数据失败:', error);
    toast.error('加载财务数据失败');
  } finally {
    setLoading(false);
  }
};
```

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00140_create_admin_financial_functions.sql` - 新增
  - 创建 `admin_get_user_account` 函数
  - 创建 `admin_get_user_payment_orders` 函数
  - 创建 `admin_get_user_financial_stats` 函数

### 前端代码
- `src/db/admin.ts` - 修改
  - 添加 `adminGetUserAccount` 函数
  - 添加 `adminGetUserPaymentOrders` 函数
  - 添加 `adminGetUserFinancialStats` 函数

- `src/components/admin/UserFinancialDetail.tsx` - 修改
  - 导入管理员专用的 API 函数
  - 修改 `loadData` 函数，根据 `isAdminView` 参数决定调用哪个 API

## 安全性说明

### 1. 权限检查
- 所有管理员专用的 RPC 函数都包含权限检查
- 只有在 `platform_admins` 表中且 `is_active = true` 的管理员才能调用
- 非管理员调用会抛出异常：`无权限访问`

### 2. SECURITY DEFINER
- 使用 `SECURITY DEFINER` 让函数以定义者（数据库所有者）的权限执行
- 这样可以绕过 RLS 策略，访问所有用户的数据
- 但必须配合权限检查使用，防止滥用

### 3. 数据隔离
- 用户端的 API 函数仍然受 RLS 策略保护
- 用户只能查看自己的数据
- 管理员通过专用的 RPC 函数查看其他用户的数据

## 测试验证

### 1. 权限检查测试
```sql
-- 以非管理员身份调用（应该失败）
SELECT admin_get_user_financial_stats('user-id'::UUID);
-- 预期结果：ERROR: 无权限访问
```

### 2. 管理员查看用户数据测试
1. 以管理员身份登录后台
2. 进入用户管理 → 选择一个用户 → 查看详情
3. 查看财务数据卡片
4. 预期结果：
   - 显示正确的可用余额、冻结金额
   - 显示正确的累计充值、实际消费、累计退款、累计收入
   - 显示完整的交易记录

### 3. 数据一致性测试
1. 登录用户账号，查看个人钱包页面，记录数据
2. 以管理员身份登录后台，查看该用户的财务数据
3. 对比两边的数据是否完全一致
4. 预期结果：所有数据完全一致

## 验收标准

- ✅ 管理员能正常查看用户的完整财务数据
- ✅ 显示的数据与用户实际数据完全一致
- ✅ 交易记录能正常显示
- ✅ 非管理员无法调用管理员专用的 RPC 函数
- ✅ 代码通过 lint 检查
- ✅ 不影响用户端的正常使用

## 后续优化建议

### 1. 统一管理员权限检查
- 可以创建一个通用的权限检查函数
- 所有管理员专用的 RPC 函数都调用这个函数
- 减少代码重复

### 2. 审计日志
- 记录管理员查看用户数据的操作
- 包括：管理员ID、查看的用户ID、操作时间、操作类型
- 便于后续审计和追溯

### 3. 权限分级
- 当前所有管理员都有相同的权限
- 未来可以考虑实现权限分级
- 例如：普通管理员只能查看，高级管理员可以修改

### 4. 数据脱敏
- 对于敏感信息（如手机号、银行卡号）
- 可以考虑在管理员视图中进行部分脱敏
- 例如：手机号显示为 133****3801

## 总结

通过创建管理员专用的 RPC 函数，使用 `SECURITY DEFINER` 绕过 RLS 策略，同时添加严格的权限检查，成功解决了管理员无法查看用户财务数据的问题。

这个方案既保证了数据安全（用户只能查看自己的数据），又满足了管理需求（管理员可以查看所有用户的数据），是一个平衡安全性和功能性的最佳实践。
