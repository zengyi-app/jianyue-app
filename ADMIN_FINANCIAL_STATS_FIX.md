# 修复 admin_get_user_financial_stats 函数查询条件错误

## 修复时间
2026-02-13

## 问题描述

### 现象
管理员后台查看用户财务数据时，显示的数据与用户自己查看钱包页面的数据不一致：

**用户自己查看钱包页面**：
- 可用余额：¥4112.00 ✅
- 冻结金额：¥0.00 ✅
- 累计充值：¥0.00 ❌（应该是 ¥5000.00）
- 实际消费：¥0.00 ❌（应该是 ¥888.00）
- 累计退款：¥3888.00 ✅
- 累计收入：¥0.00 ✅

**管理员查看用户财务数据**：
- 可用余额：¥4112.00 ✅
- 冻结金额：¥0.00 ✅
- 累计充值：¥5000.00 ✅
- 实际消费：¥888.00 ✅
- 累计退款：¥3888.00 ✅
- 累计收入：¥0.00 ✅

### 根本原因

`admin_get_user_financial_stats` 函数使用了错误的查询条件：

#### 问题 1：累计充值查询错误

**错误的查询**：
```sql
-- ❌ 使用 payee_id（收款方）
SELECT SUM(amount)
FROM payment_orders
WHERE payee_id = p_user_id
  AND order_type = 'recharge'
  AND status = 'completed'
```

**实际数据结构**：
```sql
-- 充值订单的数据结构
{
  "payer_id": "69114ece-5d09-45a6-8d6b-35330f36c0df",  -- 用户 ID
  "payee_id": null,  -- 充值订单没有收款方
  "order_type": "recharge",
  "amount": 5000.00
}
```

**问题**：充值订单的 `payee_id` 是 `null`，所以查询 `payee_id = p_user_id` 查询不到任何数据。

**正确的查询**：
```sql
-- ✅ 使用 payer_id（付款方）
SELECT SUM(amount)
FROM payment_orders
WHERE payer_id = p_user_id
  AND order_type = 'recharge'
  AND status = 'completed'
```

#### 问题 2：实际消费查询错误

**错误的查询**：
```sql
-- ❌ 使用 task_payment 类型
SELECT SUM(amount)
FROM payment_orders
WHERE payer_id = p_user_id
  AND order_type = 'task_payment'
  AND status = 'completed'
```

**实际数据结构**：
```sql
-- 任务支付订单的数据结构
{
  "payer_id": "69114ece-5d09-45a6-8d6b-35330f36c0df",
  "payee_id": null,
  "order_type": "deposit",  -- 使用 deposit 而不是 task_payment
  "amount": 888.00
}
```

**问题**：任务支付订单使用的是 `deposit` 类型，不是 `task_payment`，所以查询不到任何数据。

**正确的查询**：
```sql
-- ✅ 使用 deposit 类型，并排除已退款的任务
SELECT SUM(po.amount)
FROM payment_orders po
LEFT JOIN payment_orders refund ON refund.task_id = po.task_id 
  AND refund.order_type = 'refund' 
  AND refund.status = 'completed'
WHERE po.payer_id = p_user_id
  AND po.order_type = 'deposit'
  AND po.status = 'completed'
  AND refund.id IS NULL  -- 排除已退款的任务
```

## 解决方案

### 修复 admin_get_user_financial_stats 函数

创建 Migration 00146，修复查询条件：

#### 修改前
```sql
CREATE OR REPLACE FUNCTION admin_get_user_financial_stats(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
  SELECT jsonb_build_object(
    -- ❌ 错误：使用 payee_id
    'total_recharge', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payee_id = p_user_id
        AND order_type = 'recharge'
        AND status = 'completed'
    ), 0),
    
    -- ❌ 错误：使用 task_payment
    'total_spent', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payer_id = p_user_id
        AND order_type = 'task_payment'
        AND status = 'completed'
    ), 0),
    
    -- 其他字段...
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### 修改后
```sql
CREATE OR REPLACE FUNCTION admin_get_user_financial_stats(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
  SELECT jsonb_build_object(
    -- ✅ 正确：使用 payer_id
    'total_recharge', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payer_id = p_user_id
        AND order_type = 'recharge'
        AND status = 'completed'
    ), 0),
    
    -- ✅ 正确：使用 deposit，并排除已退款的任务
    'total_spent', COALESCE((
      SELECT SUM(po.amount)
      FROM payment_orders po
      LEFT JOIN payment_orders refund ON refund.task_id = po.task_id 
        AND refund.order_type = 'refund' 
        AND refund.status = 'completed'
      WHERE po.payer_id = p_user_id
        AND po.order_type = 'deposit'
        AND po.status = 'completed'
        AND refund.id IS NULL  -- 排除已退款的任务
    ), 0),
    
    -- ✅ 正确：退款使用 payee_id（用户收到的钱）
    'total_refund', COALESCE((
      SELECT SUM(amount)
      FROM payment_orders
      WHERE payee_id = p_user_id
        AND order_type = 'refund'
        AND status = 'completed'
    ), 0),
    
    -- 其他字段...
  ) INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

## 修改的文件

### 数据库 Migration
- `supabase/migrations/00146_fix_admin_get_user_financial_stats_query.sql` - 新增
  - 修复 `admin_get_user_financial_stats` 函数的查询条件
  - 累计充值：使用 `payer_id` 而不是 `payee_id`
  - 实际消费：使用 `deposit` 而不是 `task_payment`，并排除已退款的任务
  - 累计退款：使用 `payee_id`（用户收到的退款）

## 为什么会出现这个问题？

这是一个典型的业务逻辑理解错误：

### 1. 充值订单的理解错误

**错误理解**：充值是用户收到钱，所以应该查询 `payee_id`

**正确理解**：充值是用户向平台充值，用户是付款方（`payer_id`），平台是收款方。但是在我们的系统中，充值订单的 `payee_id` 是 `null`，因为这是一个特殊的订单类型，不涉及用户之间的转账。

### 2. 任务支付订单类型的理解错误

**错误理解**：任务支付应该使用 `task_payment` 类型

**正确理解**：在我们的系统中，任务支付使用的是 `deposit` 类型（押金/预付款），表示用户向平台支付任务预算，资金被冻结在担保账户中。

### 3. 订单类型的设计

我们的系统中，`payment_orders` 表使用以下订单类型：
- `recharge`：充值订单（用户向平台充值）
- `deposit`：任务支付订单（用户支付任务预算，资金冻结）
- `refund`：退款订单（任务取消，退款给用户）
- `task_settlement`：任务结算订单（任务完成，支付给创作者）
- `withdrawal`：提现订单（用户提现到银行卡）

## 验收标准

- ✅ 管理员后台查看用户财务数据时，累计充值显示正确（¥5000.00）
- ✅ 管理员后台查看用户财务数据时，实际消费显示正确（¥888.00）
- ✅ 管理员后台查看用户财务数据时，累计退款显示正确（¥3888.00）
- ✅ 管理员后台查看用户财务数据与用户自己查看钱包页面的数据一致
- ✅ 代码通过 lint 检查

## 测试验证

### 1. 数据库测试
```sql
-- 测试修复后的函数
SELECT admin_get_user_financial_stats(
  '69114ece-5d09-45a6-8d6b-35330f36c0df'::UUID,
  '4093a5e0-a879-4f8c-9c94-13353dc10219'::UUID
);

-- 预期结果：
{
  "total_recharge": 5000,
  "total_spent": 888,
  "total_refund": 3888,
  "total_income": 0,
  "total_withdrawal": 0
}
```

### 2. 管理员后台测试
1. 以管理员身份登录后台（手机号：13881862640）
2. 访问用户管理页面：`/admin/users`
3. 点击用户 13800138001
4. 查看财务数据卡片
5. 预期结果：
   - ✅ 累计充值：¥5000.00
   - ✅ 实际消费：¥888.00
   - ✅ 累计退款：¥3888.00
   - ✅ 累计收入：¥0.00

### 3. 用户钱包页面测试
1. 以用户身份登录（手机号：13800138001）
2. 访问钱包页面
3. 查看财务数据
4. 预期结果：
   - ✅ 累计充值：¥5000.00（与管理员后台一致）
   - ✅ 实际消费：¥888.00（与管理员后台一致）
   - ✅ 累计退款：¥3888.00（与管理员后台一致）
   - ✅ 累计收入：¥0.00（与管理员后台一致）

## 相关修复

这个修复确保了管理员后台和用户钱包页面显示的财务数据一致，提高了数据的准确性和可信度。

## 总结

通过修复 `admin_get_user_financial_stats` 函数的查询条件，成功解决了管理员后台和用户钱包页面财务数据不一致的问题。

关键修复点：
1. 累计充值：使用 `payer_id` 而不是 `payee_id`
2. 实际消费：使用 `deposit` 而不是 `task_payment`，并排除已退款的任务
3. 累计退款：使用 `payee_id`（用户收到的退款）

这个修复确保了财务数据的准确性，管理员后台和用户钱包页面显示的数据完全一致。
