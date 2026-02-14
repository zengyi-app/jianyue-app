# 信用分显示测试指南

## 问题修复总结

### 已修复的问题
1. ✅ update-credit-score Edge Function从不存在的users表字段查询数据（已修复）
2. ✅ update_user_stats RPC函数使用错误的字段名（已修复）
3. ✅ 历史评价数据的信用分未更新（已批量重算）

### 当前状态
- 所有Edge Function已重新部署
- 所有RPC函数已修复
- 所有测试用户的信用分已正确更新

## 如何验证信用分正确显示

### 方法1：前端页面验证

#### 步骤1：清除浏览器缓存
```
1. 打开浏览器开发者工具（F12）
2. 右键点击刷新按钮
3. 选择"清空缓存并硬性重新加载"
```

#### 步骤2：登录测试账号
使用以下任意测试账号登录：
- 13312345678（信用分：86）
- 13456713456（信用分：90）
- 13678150595（信用分：88）
- 13800138001（信用分：85）
- 13881862640（信用分：84）

#### 步骤3：查看个人主页
1. 点击右上角头像或"我的"
2. 进入个人主页
3. 查看信用评分卡片

#### 预期结果
- 信用评分卡片显示正确的分数
- 创作者信用分和发布者信用分都显示
- 没有400错误或连接错误

### 方法2：数据库直接查询

```sql
-- 查询所有测试用户的信用分
SELECT 
  cs.user_id,
  p.phone,
  cs.overall_score,
  cs.creator_score,
  cs.publisher_score,
  cs.total_good_ratings,
  cs.updated_at
FROM credit_scores cs
LEFT JOIN profiles p ON cs.user_id = p.id
WHERE p.phone IN ('13312345678', '13800138001', '13881862640', '13678150595', '13456713456')
ORDER BY p.phone;
```

#### 预期结果
| 手机号 | overall_score | creator_score | publisher_score | total_good_ratings |
|--------|---------------|---------------|-----------------|-------------------|
| 13312345678 | 86 | 86 | 86 | 3 |
| 13456713456 | 90 | 90 | 90 | 5 |
| 13678150595 | 88 | 88 | 88 | 3 |
| 13800138001 | 85 | 85 | 85 | 2 |
| 13881862640 | 84 | 84 | 84 | 2 |

### 方法3：浏览器控制台检查

#### 步骤1：打开开发者工具
按F12打开浏览器开发者工具

#### 步骤2：查看Network标签
1. 切换到Network标签
2. 刷新页面
3. 查找以下请求：
   - `/rest/v1/credit_scores?user_id=eq.xxx`
   - `/rest/v1/rpc/update_user_stats`

#### 预期结果
- credit_scores查询返回200状态码
- 返回的数据包含overall_score字段
- update_user_stats调用返回200状态码（不再是400）
- 没有"Failed to load resource"错误

### 方法4：测试新评价

#### 步骤1：创建测试任务
1. 登录发布者账号
2. 发布一个新任务
3. 等待创作者申请

#### 步骤2：完成任务并评价
1. 选择创作者
2. 创作者提交作品
3. 发布者验收通过
4. 双方互相评价（给5星）

#### 步骤3：检查信用分变化
1. 刷新被评价用户的个人主页
2. 查看信用分是否增加
3. 预期增加：+2分（好评）

#### 预期结果
- 评价提交成功
- 信用分立即更新（+2分）
- 没有Edge Function错误
- updated_at时间戳更新

## 常见问题排查

### Q1: 信用分显示为80分（默认值）
**可能原因：**
- 浏览器缓存未清除
- 前端查询失败

**解决方法：**
1. 清除浏览器缓存
2. 硬性刷新页面（Ctrl+Shift+R）
3. 检查浏览器控制台是否有错误

### Q2: 仍然看到400错误
**可能原因：**
- 数据库迁移未应用
- RPC函数未更新

**解决方法：**
1. 检查数据库迁移是否成功
2. 重新执行迁移：
```sql
-- 检查update_user_stats函数定义
SELECT routine_definition
FROM information_schema.routines
WHERE routine_name = 'update_user_stats';
```

### Q3: 信用分不更新
**可能原因：**
- Edge Function未重新部署
- 评价数据未保存

**解决方法：**
1. 检查ratings表是否有新记录
2. 检查Edge Function日志
3. 手动执行批量重算：
```sql
SELECT recalculate_all_credit_scores();
```

### Q4: 连接重置错误（ERR_CONNECTION_RESET）
**可能原因：**
- 网络问题
- Supabase服务暂时不可用

**解决方法：**
1. 等待几秒后重试
2. 检查网络连接
3. 检查Supabase服务状态

## 技术细节

### 信用分数据流
```
评价提交
  ↓
submit-rating Edge Function
  ↓
保存到ratings表
  ↓
调用update-credit-score Edge Function
  ↓
计算新信用分
  ↓
更新credit_scores表
  ↓
前端查询credit_scores表
  ↓
显示在个人主页
```

### 关键表和字段
- **ratings表**：存储评价记录
  - rating: 评分（1-5星）
  - is_ontime_delivery: 是否按时交付
  
- **credit_scores表**：存储信用分
  - overall_score: 综合信用分
  - creator_score: 创作者信用分
  - publisher_score: 发布者信用分
  - total_good_ratings: 好评总数

- **profiles表**：存储用户信息
  - creator_total_tasks: 创作者完成任务数
  - publisher_total_tasks: 发布者完成任务数
  - current_tasks_count: 当前任务数

### Edge Functions
- **submit-rating**: 提交评价并触发信用分更新
- **update-credit-score**: 计算并更新信用分
- **calculate-credit-score**: 批量重算信用分

### RPC Functions
- **update_user_stats**: 更新用户任务统计数据
- **recalculate_all_credit_scores**: 批量重算所有用户信用分

## 验证清单

- [ ] 清除浏览器缓存
- [ ] 登录测试账号
- [ ] 查看个人主页信用分
- [ ] 确认信用分显示正确（不是80分）
- [ ] 检查浏览器控制台无错误
- [ ] 测试新评价能正确更新信用分
- [ ] 数据库查询确认数据正确

## 修复日期
2026-02-02

## 相关文档
- CREDIT_SCORE_FIX_VERIFICATION.md - 信用分修复验证文档
