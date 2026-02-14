/**
 * 金额工具函数测试
 * 运行方式：在浏览器 Console 中复制粘贴此代码
 */

// 测试用例
const testCases = [
  { yuan: '0.01', expectedFen: 1, description: '0.01元' },
  { yuan: '1', expectedFen: 100, description: '1元' },
  { yuan: '100.01', expectedFen: 10001, description: '100.01元' },
  { yuan: '1000', expectedFen: 100000, description: '1000元' },
  { yuan: '180', expectedFen: 18000, description: '180元' },
  { yuan: '99.99', expectedFen: 9999, description: '99.99元' },
  { yuan: '123.45', expectedFen: 12345, description: '123.45元' },
];

console.log('=== 金额工具函数测试 ===\n');

// 测试 yuanToFen
console.log('1. 测试 yuanToFen（元转分）');
testCases.forEach(test => {
  const result = yuanToFen(test.yuan);
  const pass = result === test.expectedFen;
  console.log(`  ${pass ? '✅' : '❌'} ${test.description}: ${test.yuan}元 => ${result}分 (期望: ${test.expectedFen}分)`);
});

// 测试 fenToYuan
console.log('\n2. 测试 fenToYuan（分转元）');
testCases.forEach(test => {
  const result = fenToYuan(test.expectedFen);
  const expectedYuan = parseFloat(test.yuan).toFixed(2);
  const pass = result === expectedYuan;
  console.log(`  ${pass ? '✅' : '❌'} ${test.description}: ${test.expectedFen}分 => ${result}元 (期望: ${expectedYuan}元)`);
});

// 测试 subtractMoney（减法）
console.log('\n3. 测试 subtractMoney（金额减法）');
const subtractTests = [
  { fen1: 18000, fen2: 0, expected: 18000, description: '180元 - 0元 = 180元' },
  { fen1: 18000, fen2: 10000, expected: 8000, description: '180元 - 100元 = 80元' },
  { fen1: 10000, fen2: 9999, expected: 1, description: '100元 - 99.99元 = 0.01元' },
];
subtractTests.forEach(test => {
  const result = subtractMoney(test.fen1, test.fen2);
  const pass = result === test.expected;
  console.log(`  ${pass ? '✅' : '❌'} ${test.description}: ${result}分 (期望: ${test.expected}分)`);
});

// 测试 compareMoney（比较）
console.log('\n4. 测试 compareMoney（金额比较）');
const compareTests = [
  { fen1: 18000, fen2: 0, expected: 1, description: '180元 > 0元' },
  { fen1: 0, fen2: 18000, expected: -1, description: '0元 < 180元' },
  { fen1: 18000, fen2: 18000, expected: 0, description: '180元 = 180元' },
  { fen1: 10000, fen2: 9999, expected: 1, description: '100元 > 99.99元' },
];
compareTests.forEach(test => {
  const result = compareMoney(test.fen1, test.fen2);
  const pass = result === test.expected;
  const symbol = test.expected === 1 ? '>' : test.expected === -1 ? '<' : '=';
  console.log(`  ${pass ? '✅' : '❌'} ${test.description}: 结果=${result} (期望: ${test.expected})`);
});

// 测试 formatMoney（格式化）
console.log('\n5. 测试 formatMoney（金额格式化）');
const formatTests = [
  { fen: 1, expected: '¥0.01', description: '1分' },
  { fen: 100, expected: '¥1.00', description: '100分' },
  { fen: 18000, expected: '¥180.00', description: '18000分' },
  { fen: 9999, expected: '¥99.99', description: '9999分' },
];
formatTests.forEach(test => {
  const result = formatMoney(test.fen);
  const pass = result === test.expected;
  console.log(`  ${pass ? '✅' : '❌'} ${test.description}: ${result} (期望: ${test.expected})`);
});

// 测试原问题场景
console.log('\n6. 测试原问题场景（180元余额不足）');
const currentBalance = 0; // 元
const requiredAmount = 180; // 元
const currentBalanceFen = yuanToFen(currentBalance);
const requiredAmountFen = yuanToFen(requiredAmount);
const shortfallFen = Math.max(0, subtractMoney(requiredAmountFen, currentBalanceFen));
const shortfall = fenToYuan(shortfallFen);

console.log(`  当前余额: ${currentBalance}元 (${currentBalanceFen}分)`);
console.log(`  需要支付: ${requiredAmount}元 (${requiredAmountFen}分)`);
console.log(`  还需充值: ${shortfall}元 (${shortfallFen}分)`);
console.log(`  ${shortfall === '180.00' ? '✅' : '❌'} 结果正确: ${shortfall}元 (期望: 180.00元)`);

console.log('\n=== 测试完成 ===');
