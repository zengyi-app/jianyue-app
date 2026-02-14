# 短信验证触发规则优化 - 快速参考指南

## 新的验证规则

### 需要短信验证的条件（所有条件必须同时满足）
```tsx
const needSmsVerification = 
  budget >= SMS_VERIFICATION_THRESHOLD &&           // 1. 任务金额 ≥ 200元
  currentBalance >= SMS_VERIFICATION_THRESHOLD &&   // 2. 用户余额 ≥ 200元
  currentBalance >= budget &&                       // 3. 用户余额 ≥ 任务金额
  !skipSmsVerification &&                           // 4. 非充值后自动发布
  !smsVerified;                                     // 5. 未验证
```

### 不需要短信验证的情况
1. ❌ 任务金额 < 200元
2. ❌ 用户余额 < 200元
3. ❌ 用户余额 < 任务金额（余额不足，会先弹充值窗口）
4. ❌ skipSmsVerification = true（充值后自动发布）
5. ❌ smsVerified = true（已验证）

## 核心思想

### 存量资金大额支付 → 需要验证
- 用户账户中已有 ≥200元 的余额
- 要支付 ≥200元 的任务
- **目的**：防止账户被盗后通过发布高额任务转移"存量资金"

### 充值后立即支付 → 无需验证
- 用户充值后立即发布任务
- **原因**：充值操作本身已有支付验证（银行卡、支付宝等）
- **安全性**：资金来源可追溯，不会增加安全风险

### 小额支付 → 无需验证
- 任务金额 < 200元
- **原因**：金额较小，风险可控

### 余额不足200 → 无需验证
- 用户余额 < 200元
- **原因**：不是"存量资金"，风险较低

## 代码实现

### 1. 新增状态
```tsx
const [skipSmsVerification, setSkipSmsVerification] = useState(false);
```

### 2. 修改验证逻辑
```tsx
// 余额充足，检查是否需要短信验证
const needSmsVerification = 
  budget >= SMS_VERIFICATION_THRESHOLD && 
  currentBalance >= SMS_VERIFICATION_THRESHOLD && 
  currentBalance >= budget &&
  !skipSmsVerification &&
  !smsVerified;

if (needSmsVerification) {
  setShowSmsDialog(true);
  return;
}
```

### 3. 修改充值成功后的逻辑
```tsx
const handleRechargeSuccess = async () => {
  setPendingPublish(true);
  setSkipSmsVerification(true); // 设置跳过标识
  
  setTimeout(async () => {
    await executePublish();      // 直接发布
    setPendingPublish(false);
    setSkipSmsVerification(false); // 重置跳过标识
  }, 500);
};
```

## 常见场景

### 场景 1：余额300元，发布250元任务
```
余额：300元 ≥ 200元 ✅
任务：250元 ≥ 200元 ✅
余额 ≥ 任务 ✅
skipSmsVerification = false ✅

→ 需要短信验证
```

### 场景 2：余额150元，发布180元任务
```
余额：150元 < 200元 ❌
任务：180元 < 200元 ❌

→ 不需要短信验证
```

### 场景 3：余额80元，充值后发布250元任务
```
充值前余额：80元
充值金额：170元
充值后余额：250元

skipSmsVerification = true ✅（充值后自动发布）

→ 不需要短信验证
```

### 场景 4：余额150元，充值后发布250元任务
```
充值前余额：150元
充值金额：100元
充值后余额：250元

skipSmsVerification = true ✅（充值后自动发布）

→ 不需要短信验证
```

### 场景 5：余额200元，发布200元任务
```
余额：200元 ≥ 200元 ✅
任务：200元 ≥ 200元 ✅
余额 ≥ 任务 ✅
skipSmsVerification = false ✅

→ 需要短信验证
```

### 场景 6：余额50元，充值后发布180元任务
```
充值前余额：50元
充值金额：130元
充值后余额：180元

任务：180元 < 200元 ❌

→ 不需要短信验证（任务金额未达阈值）
```

## 边界情况总结表

| 场景 | 余额 | 任务金额 | 是否需充值 | 充值后余额 | 是否弹验证码 | 说明 |
|------|------|---------|-----------|-----------|------------|------|
| 1 | 300 | 250 | 否 | - | **是** | 存量资金大额支付 |
| 2 | 150 | 180 | 否 | - | **否** | 存量资金少 |
| 3 | 80 | 250 | 是 | 250 | **否** | 充值后自动发布 |
| 4 | 150 | 250 | 是 | 250 | **否** | 充值后自动发布 |
| 5 | 200 | 200 | 否 | - | **是** | 存量资金已达阈值 |
| 6 | 50 | 180 | 是 | 180 | **否** | 任务金额未达阈值 |
| 7 | 300 | 180 | 否 | - | **否** | 任务金额未达阈值 |

## 状态管理

### skipSmsVerification 状态
```tsx
// 初始值：false（默认不跳过验证）
const [skipSmsVerification, setSkipSmsVerification] = useState(false);

// 充值成功后：设置为 true
setSkipSmsVerification(true);

// 发布完成后：重置为 false
setSkipSmsVerification(false);
```

### 状态流转
```
1. 用户点击"发布" → skipSmsVerification = false
2. 余额不足，弹出充值窗口
3. 充值成功 → skipSmsVerification = true
4. 自动发布任务
5. 发布完成 → skipSmsVerification = false
```

## 注意事项

### ✅ 应该做的
1. 充值成功后，设置 `skipSmsVerification = true`
2. 发布完成后，重置 `skipSmsVerification = false`
3. 验证逻辑中，检查所有5个条件
4. 充值后自动发布，不再检查短信验证

### ❌ 不应该做的
1. 忘记重置 `skipSmsVerification` 状态
2. 充值后仍然检查短信验证
3. 只检查任务金额，不检查用户余额
4. 不考虑 `skipSmsVerification` 标识

## 测试要点

### 必测场景
1. ✅ 余额充足且≥200，任务金额≥200 → 需要验证
2. ✅ 余额充足但＜200，任务金额≥200 → 不需要验证
3. ✅ 余额不足，充值后自动发布 → 不需要验证
4. ✅ 充值后手动再次发布 → 需要验证
5. ✅ 任务金额＜200 → 不需要验证

### 边界测试
1. ✅ 余额刚好等于200元
2. ✅ 任务金额刚好等于200元
3. ✅ 余额刚好等于任务金额
4. ✅ 验证码输入错误
5. ✅ 验证码输入正确

## 常见问题

### Q: 为什么充值后不需要验证？
A: 充值操作本身已有支付验证（银行卡、支付宝等），资金来源可追溯，不会增加安全风险。充值后立即发布任务，用户体验更流畅。

### Q: 为什么余额<200元不需要验证？
A: 余额<200元不是"存量资金"，风险较低。即使账户被盗，也无法通过发布高额任务转移大量资金。

### Q: 为什么任务金额<200元不需要验证？
A: 金额较小，风险可控。即使账户被盗，也无法通过发布小额任务转移大量资金。

### Q: 充值后手动再次发布需要验证吗？
A: 需要。因为此时 `skipSmsVerification = false`（已重置），且余额≥200元，任务金额≥200元，满足验证条件。

### Q: 如何测试充值后自动发布？
A: 
1. 余额不足时点击"发布"
2. 弹出充值窗口，充值成功
3. 观察是否弹出短信验证窗口（应该不弹出）
4. 观察任务是否自动发布成功（应该成功）

## 调试技巧

### 查看验证条件
```tsx
console.log('验证条件检查：', {
  budget,
  currentBalance,
  SMS_VERIFICATION_THRESHOLD,
  skipSmsVerification,
  smsVerified,
  needSmsVerification: 
    budget >= SMS_VERIFICATION_THRESHOLD && 
    currentBalance >= SMS_VERIFICATION_THRESHOLD && 
    currentBalance >= budget &&
    !skipSmsVerification &&
    !smsVerified
});
```

### 查看状态变化
```tsx
console.log('skipSmsVerification 状态：', skipSmsVerification);
console.log('smsVerified 状态：', smsVerified);
console.log('currentBalance：', currentBalance);
```

## 相关文档
- `SMS_VERIFICATION_OPTIMIZATION_TEST.md` - 详细测试用例
- `SMS_VERIFICATION_OPTIMIZATION_SUMMARY.md` - 完整优化总结
