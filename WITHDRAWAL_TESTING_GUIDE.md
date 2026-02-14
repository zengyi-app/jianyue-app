# 提现流程测试指南

## 测试环境准备

1. 确保有管理员账号（手机号：13881862640）
2. 确保有普通用户账号并有余额
3. 确保用户已添加提现账户

## 测试流程

### 1. 用户申请提现

**操作步骤**：
1. 登录普通用户账号
2. 进入"我的钱包"页面
3. 点击"提现"按钮
4. 选择提现账户
5. 输入提现金额
6. 点击"确认提现"

**预期结果**：
- 提现申请创建成功
- 订单状态：`pending`（待审核）
- 用户余额减少
- 资金冻结在提现订单中

**数据库验证**：
```sql
-- 查看提现订单
SELECT id, order_no, amount, status, created_at
FROM payment_orders
WHERE order_type = 'withdrawal'
ORDER BY created_at DESC
LIMIT 1;

-- 查看用户余额
SELECT balance FROM virtual_accounts WHERE user_id = '用户ID';
```

### 2. 管理员审核通过

**操作步骤**：
1. 登录管理员账号
2. 进入"提现审核"页面
3. 找到待审核的提现申请
4. 点击"审核通过"按钮
5. 确认操作

**预期结果**：
- 订单状态：`pending` → `approved`（审核通过）
- 用户收到通知："提现申请已审核通过，正在处理打款"
- 资金继续冻结
- 管理员操作日志记录

**数据库验证**：
```sql
-- 查看订单状态
SELECT id, status, reviewed_by, reviewed_at
FROM payment_orders
WHERE id = '订单ID';

-- 查看通知
SELECT * FROM notifications
WHERE user_id = '用户ID'
ORDER BY created_at DESC
LIMIT 1;
```

### 3. 系统开始打款

**操作步骤**（管理员或系统自动触发）：
```typescript
// 调用API
await processWithdrawalPayout(orderId, 'THIRD_PARTY_ORDER_NO_123');
```

**预期结果**：
- 订单状态：`approved` → `processing`（打款中）
- 记录第三方订单号
- 用户收到通知："提现正在打款中"
- 资金继续冻结

**数据库验证**：
```sql
-- 查看订单状态
SELECT id, status, third_party_order_no, updated_at
FROM payment_orders
WHERE id = '订单ID';
```

### 4. 接收打款成功回调

**操作步骤**（模拟第三方支付回调）：
```bash
curl -X POST https://your-project.supabase.co/functions/v1/payout-callback \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "订单ID",
    "third_party_order_no": "THIRD_PARTY_ORDER_NO_123",
    "status": "success",
    "amount": 100.00,
    "callback_time": "2026-02-07T15:30:00Z"
  }'
```

**预期结果**：
- 订单状态：`processing` → `completed`（已到账）
- 记录回调数据
- 用户收到通知："提现已成功到账"
- 资金解冻（已到账，不再冻结）

**数据库验证**：
```sql
-- 查看订单状态
SELECT id, status, completed_at, callback_data
FROM payment_orders
WHERE id = '订单ID';

-- 验证资金不再冻结
SELECT 
  (SELECT SUM(amount) FROM payment_orders 
   WHERE order_type = 'withdrawal' 
   AND status IN ('pending', 'approved', 'processing')) AS frozen_amount;
```

### 5. 接收打款失败回调

**操作步骤**（模拟第三方支付回调）：
```bash
curl -X POST https://your-project.supabase.co/functions/v1/payout-callback \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "订单ID",
    "third_party_order_no": "THIRD_PARTY_ORDER_NO_123",
    "status": "failed",
    "amount": 100.00,
    "failure_reason": "银行卡信息错误",
    "callback_time": "2026-02-07T15:30:00Z"
  }'
```

**预期结果**：
- 订单状态：`processing` → `failed`（打款失败）
- 记录失败原因和回调数据
- 用户收到通知："提现失败，金额已退回账户"
- 资金解冻并退回用户余额

**数据库验证**：
```sql
-- 查看订单状态
SELECT id, status, rejection_reason, callback_data
FROM payment_orders
WHERE id = '订单ID';

-- 验证余额已退回
SELECT balance FROM virtual_accounts WHERE user_id = '用户ID';
```

### 6. 查询异常订单

**操作步骤**（管理员或系统定时任务）：
```typescript
// 查询超过30分钟未完成的订单
const stuckOrders = await getStuckWithdrawalOrders(30);
console.log('异常订单:', stuckOrders);
```

**预期结果**：
- 返回长时间处于 `processing` 状态的订单列表
- 包含订单信息和卡住时长

**数据库验证**：
```sql
-- 手动查询异常订单
SELECT * FROM get_stuck_withdrawal_orders(30);
```

## 资金总览测试

### 访问管理员仪表盘

**操作步骤**：
1. 登录管理员账号
2. 访问仪表盘页面

**预期结果**：
- 显示5个资金数据项：
  - 总在管理资金
  - 用户可用资金
  - 任务担保资金
  - 提现冻结资金
  - 平台累计佣金

**数据验证**：
```sql
-- 手动验证数据
SELECT * FROM get_financial_overview_stats();

-- 验证计算公式
-- 总在管资金 = 用户可用余额 + 任务担保资金 + 提现冻结资金
SELECT 
  (SELECT SUM(balance) FROM virtual_accounts) AS user_balance,
  (SELECT SUM(amount) FROM escrow_records WHERE status = 'frozen') AS escrow,
  (SELECT SUM(amount) FROM payment_orders 
   WHERE order_type = 'withdrawal' 
   AND status IN ('pending', 'approved', 'processing')) AS withdrawal_frozen,
  (SELECT SUM(commission_amount) FROM settlement_logs) AS commission;
```

## 常见问题排查

### 问题1：提现申请失败

**可能原因**：
- 余额不足
- 提现金额低于最低限额
- 提现金额超过最高限额
- 未添加提现账户

**排查方法**：
```sql
-- 检查用户余额
SELECT balance FROM virtual_accounts WHERE user_id = '用户ID';

-- 检查提现配置
SELECT * FROM withdrawal_config;

-- 检查提现账户
SELECT * FROM withdrawal_accounts WHERE user_id = '用户ID';
```

### 问题2：订单卡在processing状态

**可能原因**：
- 第三方支付接口未响应
- 回调接口未收到通知
- 网络问题

**排查方法**：
```sql
-- 查询异常订单
SELECT * FROM get_stuck_withdrawal_orders(30);

-- 手动完成订单
SELECT complete_withdrawal_payout('订单ID', NULL);

-- 或手动标记失败
SELECT fail_withdrawal_payout('订单ID', '超时未响应', NULL);
```

### 问题3：资金总览数据不准确

**可能原因**：
- 数据未同步
- 计算逻辑错误

**排查方法**：
```sql
-- 重新计算并对比
SELECT * FROM get_financial_overview_stats();

-- 手动验证各项数据
SELECT 
  (SELECT SUM(balance) FROM virtual_accounts) AS user_balance,
  (SELECT SUM(amount) FROM escrow_records WHERE status = 'frozen') AS escrow,
  (SELECT SUM(amount) FROM payment_orders 
   WHERE order_type = 'withdrawal' 
   AND status IN ('pending', 'approved', 'processing')) AS withdrawal_frozen;
```

## 自动化测试脚本

```typescript
// 完整提现流程测试
async function testWithdrawalFlow() {
  // 1. 创建提现申请
  const orderId = await createWithdrawal({
    amount: 100,
    withdrawal_account_id: 'account_id'
  });
  console.log('✅ 提现申请创建成功:', orderId);

  // 2. 管理员审核通过
  await approveWithdrawal(orderId);
  console.log('✅ 审核通过');

  // 3. 开始打款
  await processWithdrawalPayout(orderId, 'THIRD_PARTY_123');
  console.log('✅ 开始打款');

  // 4. 模拟回调成功
  await fetch('/functions/v1/payout-callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      order_id: orderId,
      third_party_order_no: 'THIRD_PARTY_123',
      status: 'success',
      amount: 100,
      callback_time: new Date().toISOString()
    })
  });
  console.log('✅ 打款成功');

  // 5. 验证订单状态
  const order = await getWithdrawalDetail(orderId);
  console.log('订单状态:', order.status); // 应该是 'completed'
}
```
