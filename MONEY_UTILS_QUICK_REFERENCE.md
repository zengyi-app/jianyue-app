# 金额处理快速参考指南

## 使用金额工具函数

### 导入
```typescript
import { 
  yuanToFen, 
  fenToYuan, 
  formatMoney, 
  addMoney, 
  subtractMoney, 
  compareMoney 
} from '@/utils/money';
```

## 常见场景

### 1. 金额比较
```typescript
// ❌ 错误：直接比较浮点数
if (balance < budget) {
  // ...
}

// ✅ 正确：转换为分后比较
const balanceFen = yuanToFen(balance);
const budgetFen = yuanToFen(budget);
if (compareMoney(balanceFen, budgetFen) < 0) {
  // ...
}
```

### 2. 金额计算
```typescript
// ❌ 错误：直接进行浮点数运算
const shortfall = requiredAmount - currentBalance;

// ✅ 正确：转换为分后计算
const requiredFen = yuanToFen(requiredAmount);
const balanceFen = yuanToFen(currentBalance);
const shortfallFen = subtractMoney(requiredFen, balanceFen);
const shortfall = parseFloat(fenToYuan(shortfallFen));
```

### 3. 金额展示
```typescript
// ❌ 错误：使用 toFixed
toast.success(`已扣除 ¥${amount.toFixed(2)}`);

// ✅ 正确：使用 formatMoney
toast.success(`已扣除 ${formatMoney(yuanToFen(amount))}`);
```

### 4. 金额输入
```typescript
// ✅ 输入框绑定字符串
<Input
  type="text"
  value={amountStr}
  onChange={(e) => setAmountStr(filterMoneyInput(e.target.value))}
/>

// ✅ 提交时转换为分
const amountFen = yuanToFen(amountStr);
```

## API 参考

### yuanToFen(yuan)
将元转换为分（整数）
```typescript
yuanToFen('180') // => 18000
yuanToFen('180.50') // => 18050
yuanToFen(180) // => 18000
```

### fenToYuan(fen)
将分转换为元（字符串，保留两位小数）
```typescript
fenToYuan(18000) // => '180.00'
fenToYuan(18050) // => '180.50'
fenToYuan(1) // => '0.01'
```

### formatMoney(fen, showSymbol)
格式化金额显示
```typescript
formatMoney(18000) // => '¥180.00'
formatMoney(18000, false) // => '180.00'
```

### compareMoney(fen1, fen2)
比较两个金额
```typescript
compareMoney(18000, 10000) // => 1 (fen1 > fen2)
compareMoney(10000, 18000) // => -1 (fen1 < fen2)
compareMoney(18000, 18000) // => 0 (fen1 === fen2)
```

### addMoney(fen1, fen2)
金额加法
```typescript
addMoney(18000, 5000) // => 23000
```

### subtractMoney(fen1, fen2)
金额减法
```typescript
subtractMoney(18000, 5000) // => 13000
```

### multiplyMoney(fen, multiplier)
金额乘法
```typescript
multiplyMoney(18000, 0.05) // => 900 (计算5%佣金)
```

## 注意事项

### ✅ 应该做的
1. 所有金额计算都转换为分（整数）
2. 使用工具函数进行金额运算
3. 展示时使用 formatMoney 或 fenToYuan
4. 输入时使用字符串，提交时转换

### ❌ 不应该做的
1. 直接进行浮点数运算（+、-、*、/）
2. 直接比较浮点数（<、>、===）
3. 使用 toFixed 进行金额展示
4. 使用 parseFloat 进行金额计算

## 示例代码

### 完整的充值流程
```typescript
// 1. 获取用户输入（字符串）
const [amountStr, setAmountStr] = useState('');

// 2. 验证输入
if (!isValidMoneyInput(amountStr)) {
  toast.error('请输入有效的金额');
  return;
}

// 3. 转换为分进行计算
const amountFen = yuanToFen(amountStr);
const balanceFen = yuanToFen(currentBalance);
const newBalanceFen = addMoney(balanceFen, amountFen);

// 4. 调用 API（传输元）
await recharge(parseFloat(amountStr));

// 5. 展示结果
toast.success(`充值成功！当前余额：${formatMoney(newBalanceFen)}`);
```

### 完整的余额检查流程
```typescript
// 1. 获取余额和预算（元）
const balance = account.balance; // 100.00
const budget = parseFloat(formData.budget); // 180.00

// 2. 转换为分
const balanceFen = yuanToFen(balance); // 10000
const budgetFen = yuanToFen(budget); // 18000

// 3. 比较
if (compareMoney(balanceFen, budgetFen) < 0) {
  // 余额不足
  const shortfallFen = subtractMoney(budgetFen, balanceFen); // 8000
  const shortfall = fenToYuan(shortfallFen); // '80.00'
  
  toast.error(`余额不足，还需充值 ¥${shortfall}`);
  return;
}

// 4. 余额充足，继续
await publish();
```

## 测试
```javascript
// 在浏览器 Console 中测试
import { yuanToFen, fenToYuan, subtractMoney } from '@/utils/money';

// 测试 180 元场景
const balance = yuanToFen(0);
const required = yuanToFen(180);
const shortfall = subtractMoney(required, balance);
console.log(fenToYuan(shortfall)); // 应该输出: "180.00"
```

## 常见问题

### Q: 为什么不直接修改数据库？
A: 数据库有大量触发器依赖金额字段，修改风险太大。应用层处理更灵活。

### Q: API 传输用元还是分？
A: 当前保持用元传输，保持兼容性。但在应用层立即转换为分进行计算。

### Q: 如何处理佣金计算？
A: 使用 multiplyMoney 函数，例如：`multiplyMoney(amountFen, 0.05)` 计算5%佣金。

### Q: 如何处理四舍五入？
A: 工具函数内部使用 Math.round 进行四舍五入，确保精度。
