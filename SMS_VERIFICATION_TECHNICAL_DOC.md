# 任务支付短信验证功能 - 技术文档

## 功能概述
为任务支付增加短信验证安全功能，防止账户被盗后通过发布高额任务转移资金。

## 核心规则
- **触发条件**：任务支付金额 ≥ 200元
- **验证码有效期**：5分钟
- **发送频率限制**：同一手机号60秒内只能发送一次
- **万能测试码**：123456（仅测试模式有效）
- **测试模式**：当前已启用

## 技术实现

### 1. 数据库层

#### 表结构：sms_verification_codes
```sql
- id: UUID (主键)
- mobile: TEXT (手机号)
- code: TEXT (验证码)
- purpose: TEXT (业务类型，如 'task_payment')
- created_at: TIMESTAMPTZ (创建时间)
- expires_at: TIMESTAMPTZ (过期时间)
- is_used: BOOLEAN (是否已使用)
- used_at: TIMESTAMPTZ (使用时间)
- ip_address: TEXT (IP地址)
```

#### RPC 函数

**send_sms_code(p_mobile, p_purpose)**
- 功能：发送短信验证码
- 参数：
  - p_mobile: 手机号
  - p_purpose: 业务类型（默认 'task_payment'）
- 返回：
  ```json
  {
    "success": true,
    "message": "验证码已发送",
    "debug_code": "123456",  // 仅测试模式
    "expires_in": 300
  }
  ```
- 逻辑：
  1. 检查60秒内是否已发送
  2. 生成6位随机验证码
  3. 存储到数据库（5分钟过期）
  4. 测试模式下返回验证码明文

**verify_sms_code(p_mobile, p_code, p_purpose)**
- 功能：验证短信验证码
- 参数：
  - p_mobile: 手机号
  - p_code: 验证码
  - p_purpose: 业务类型（默认 'task_payment'）
- 返回：
  ```json
  {
    "success": true,
    "message": "验证成功"
  }
  ```
- 逻辑：
  1. 测试模式下，万能码123456直接通过
  2. 查找最新的未使用验证码
  3. 检查是否过期
  4. 验证码匹配则标记为已使用
  5. 不匹配则抛出异常

### 2. API 层

#### src/db/api.ts

**sendSmsCode(mobile, purpose)**
```typescript
// 发送短信验证码
const result = await sendSmsCode('13800138000', 'task_payment');
// 返回: { success: true, message: '验证码已发送', debug_code: '123456', expires_in: 300 }
```

**verifySmsCode(mobile, code, purpose)**
```typescript
// 验证短信验证码
const result = await verifySmsCode('13800138000', '123456', 'task_payment');
// 返回: { success: true, message: '验证成功' }
```

### 3. 前端组件

#### SmsVerificationDialog.tsx
短信验证弹窗组件，提供以下功能：
- 显示支付金额和验证手机号
- 验证码输入框（6位数字）
- 获取验证码按钮（带60秒倒计时）
- 测试模式下显示调试信息
- 一键填充功能（测试模式）
- 自动发送验证码（弹窗打开时）

#### PublishTaskPage.tsx
任务发布页面集成：
- 检查任务金额是否 ≥ 200元
- 余额充足后检查是否需要短信验证
- 弹出验证码窗口
- 验证通过后自动继续发布流程

## 业务流程

### 流程1：正常发布（金额 < 200元）
```
用户填写表单 → 点击发布 → 检查余额 → 直接发布成功
```

### 流程2：正常发布（金额 ≥ 200元）
```
用户填写表单 → 点击发布 → 检查余额 → 弹出验证码窗口 
→ 用户输入验证码 → 验证通过 → 自动发布成功
```

### 流程3：余额不足 + 充值 + 验证
```
用户填写表单 → 点击发布 → 检查余额不足 → 弹出充值窗口 
→ 用户充值 → 充值成功 → 弹出验证码窗口 
→ 用户输入验证码 → 验证通过 → 自动发布成功
```

## 配置说明

### 当前配置
- **SMS_VERIFICATION_THRESHOLD**: 200（硬编码在 PublishTaskPage.tsx）
- **v_mock_enabled**: TRUE（硬编码在数据库函数中）
- **v_universal_code**: '123456'（硬编码在数据库函数中）

### 后续优化建议
1. 将阈值改为环境变量或配置项
2. 将测试模式开关改为环境变量
3. 支持管理后台动态配置
4. 集成真实短信服务商

## 安全特性

### 1. 频率限制
- 同一手机号60秒内只能发送一次验证码
- 防止短信轰炸攻击

### 2. 验证码过期
- 验证码5分钟后自动失效
- 防止验证码被长期使用

### 3. 一次性使用
- 验证码验证成功后立即标记为已使用
- 防止验证码被重复使用

### 4. 万能码限制
- 万能码仅在测试模式下有效
- 生产环境自动失效

## 测试验证

### 数据库函数测试
```sql
-- 发送验证码
SELECT send_sms_code('13800138000', 'task_payment');

-- 验证万能码
SELECT verify_sms_code('13800138000', '123456', 'task_payment');

-- 验证实际验证码
SELECT verify_sms_code('13800138000', '生成的验证码', 'task_payment');

-- 验证错误验证码（会抛出异常）
SELECT verify_sms_code('13800138000', '000000', 'task_payment');
```

### 前端测试
详见 `SMS_VERIFICATION_TEST_GUIDE.md`

## 错误处理

### 常见错误及处理
1. **"操作太频繁，请稍后再试"**
   - 原因：60秒内重复发送
   - 处理：等待倒计时结束后重试

2. **"验证码已失效，请重新获取"**
   - 原因：验证码过期或不存在
   - 处理：重新获取验证码

3. **"验证码错误"**
   - 原因：输入的验证码不匹配
   - 处理：检查输入，或重新获取验证码

## 扩展性设计

### 支持更多业务场景
通过 purpose 参数区分不同业务：
- 'task_payment': 任务支付
- 'withdrawal': 提现
- 'security_settings': 安全设置修改
- 'large_transfer': 大额转账

### 切换到生产模式
1. 修改数据库函数：
   ```sql
   v_mock_enabled := FALSE;
   ```

2. 集成真实短信服务商：
   - 在发送验证码函数中调用短信API
   - 移除 debug_code 返回字段
   - 配置短信模板和签名

3. 环境变量配置：
   ```env
   SMS_PROVIDER=aliyun
   SMS_ACCESS_KEY=xxx
   SMS_ACCESS_SECRET=xxx
   SMS_SIGN_NAME=剪约
   SMS_TEMPLATE_CODE=SMS_123456
   ```

## 维护建议

### 定期清理过期验证码
```sql
-- 手动清理
SELECT cleanup_expired_sms_codes();

-- 或设置定时任务（每天凌晨执行）
-- 使用 pg_cron 或外部定时任务
```

### 监控指标
- 验证码发送成功率
- 验证码验证成功率
- 平均验证时长
- 频率限制触发次数

## 版本历史
- v1.0.0 (2026-02-11): 初始版本，支持测试模式和万能码
