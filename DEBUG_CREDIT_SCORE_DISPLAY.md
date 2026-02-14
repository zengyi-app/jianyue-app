# 信用分显示问题调试指南

## 当前状态
- 数据库中的信用分数据正确（已验证）
- RLS策略正确（所有人可以查看）
- 前端代码已添加详细调试日志
- 需要用户配合查看浏览器控制台日志

## 调试步骤

### 步骤1：完全清除浏览器缓存
这是最重要的一步，必须彻底清除缓存：

#### Chrome浏览器
1. 按 `F12` 打开开发者工具
2. 右键点击刷新按钮（地址栏左侧）
3. 选择"清空缓存并硬性重新加载"
4. 或者：
   - 按 `Ctrl+Shift+Delete`（Windows）或 `Cmd+Shift+Delete`（Mac）
   - 选择"缓存的图片和文件"
   - 时间范围选择"全部"
   - 点击"清除数据"

#### Edge浏览器
1. 按 `F12` 打开开发者工具
2. 右键点击刷新按钮
3. 选择"清空缓存并硬性重新加载"

#### Safari浏览器
1. 按 `Cmd+Option+E` 清空缓存
2. 按 `Cmd+R` 刷新页面

### 步骤2：打开开发者工具并查看Console
1. 按 `F12` 打开开发者工具
2. 切换到 `Console` 标签
3. 确保没有过滤器（Filter应该为空或显示"All levels"）
4. 清除之前的日志（点击🚫图标）

### 步骤3：登录并访问个人主页
1. 使用测试账号登录（例如：13678150595）
2. 点击右上角头像或"我的"进入个人主页
3. 等待页面完全加载

### 步骤4：查看Console日志
在Console中应该看到类似以下的日志：

#### 正常情况（数据查询成功）
```
[CreatorCreditCard] 开始查询信用分, userId: 099676c8-661e-4875-8dd0-10d42dbcea00
[CreatorCreditCard] 查询结果: {data: {…}, error: null}
[CreatorCreditCard] 设置信用分数据: {user_id: "099676c8-661e-4875-8dd0-10d42dbcea00", overall_score: 88, creator_score: 88, ...}
[PublisherCreditCard] 开始查询信用分, userId: 099676c8-661e-4875-8dd0-10d42dbcea00
[PublisherCreditCard] 查询结果: {data: {…}, error: null}
[PublisherCreditCard] 设置信用分数据: {user_id: "099676c8-661e-4875-8dd0-10d42dbcea00", overall_score: 88, publisher_score: 88, ...}
```

#### 异常情况1（没有数据）
```
[CreatorCreditCard] 开始查询信用分, userId: 099676c8-661e-4875-8dd0-10d42dbcea00
[CreatorCreditCard] 查询结果: {data: null, error: null}
[CreatorCreditCard] 没有数据，使用默认值80分
```

#### 异常情况2（查询错误）
```
[CreatorCreditCard] 开始查询信用分, userId: 099676c8-661e-4875-8dd0-10d42dbcea00
[CreatorCreditCard] 查询结果: {data: null, error: {…}}
[CreatorCreditCard] 查询错误: {message: "...", ...}
获取创作者信用分失败: Error: ...
```

### 步骤5：展开查看详细数据
1. 点击日志中的 `{data: {…}}` 展开查看完整数据
2. 确认 `overall_score` 字段的值
3. 截图或复制日志内容

### 步骤6：检查Network请求
1. 切换到 `Network` 标签
2. 刷新页面
3. 在Filter中输入 `credit_scores`
4. 找到 `/rest/v1/credit_scores?user_id=eq.xxx` 请求
5. 点击该请求，查看：
   - Status Code（应该是200）
   - Response（查看返回的数据）
   - Preview（查看格式化的数据）

#### 预期Response
```json
[
  {
    "user_id": "099676c8-661e-4875-8dd0-10d42dbcea00",
    "overall_score": 88,
    "creator_score": 88,
    "publisher_score": 88,
    "total_good_ratings": 3,
    ...
  }
]
```

## 可能的问题和解决方案

### 问题1：userId是undefined或null
**症状：**
```
[CreatorCreditCard] 开始查询信用分, userId: undefined
```

**原因：** useAuth返回的user对象为空或user.id不存在

**解决方案：**
1. 检查是否已登录
2. 退出登录后重新登录
3. 检查AuthContext是否正常工作

### 问题2：查询返回null但没有error
**症状：**
```
[CreatorCreditCard] 查询结果: {data: null, error: null}
[CreatorCreditCard] 没有数据，使用默认值80分
```

**原因：** 
- RLS策略阻止了查询
- 数据库中确实没有该用户的记录

**解决方案：**
1. 检查RLS策略
2. 为该用户创建credit_scores记录：
```sql
INSERT INTO credit_scores (user_id, overall_score, creator_score, publisher_score)
VALUES ('用户ID', 80, 80, 80)
ON CONFLICT (user_id) DO NOTHING;
```

### 问题3：查询返回error
**症状：**
```
[CreatorCreditCard] 查询错误: {message: "...", code: "..."}
```

**原因：** 数据库连接问题或权限问题

**解决方案：**
1. 检查Supabase连接
2. 检查API密钥是否正确
3. 检查RLS策略

### 问题4：数据查询成功但页面显示80分
**症状：**
```
[CreatorCreditCard] 设置信用分数据: {overall_score: 88, ...}
```
但页面上显示80分

**原因：** 
- 组件渲染问题
- 状态更新问题
- CSS问题导致显示错误的值

**解决方案：**
1. 检查React DevTools中的组件state
2. 检查是否有其他组件覆盖了显示
3. 检查CSS是否隐藏了正确的值

## 测试账号信息

| 手机号 | 用户ID | 预期信用分 |
|--------|--------|-----------|
| 13312345678 | 3878c887-4383-44cb-8262-bbab772e37f9 | 86 |
| 13456713456 | cfe98970-5036-421c-bc68-c0cd9355ef18 | 90 |
| 13678150595 | 099676c8-661e-4875-8dd0-10d42dbcea00 | 88 |
| 13800138001 | 69114ece-5d09-45a6-8d6b-35330f36c0df | 85 |
| 13881862640 | 94ff622d-2645-458c-8d87-ae506f117af2 | 84 |

## 下一步行动

请按照以上步骤操作，并提供以下信息：

1. **Console日志截图**：包含 `[CreatorCreditCard]` 和 `[PublisherCreditCard]` 的日志
2. **Network请求截图**：`credit_scores` 请求的Response
3. **页面截图**：显示信用分的个人主页
4. **使用的测试账号**：手机号

有了这些信息，我们就能准确定位问题所在。

## 快速验证命令

如果你有数据库访问权限，可以直接运行以下SQL验证数据：

```sql
-- 验证用户13678150595的信用分数据
SELECT 
  cs.user_id,
  p.phone,
  cs.overall_score,
  cs.creator_score,
  cs.publisher_score,
  cs.updated_at
FROM credit_scores cs
LEFT JOIN profiles p ON cs.user_id = p.id
WHERE p.phone = '13678150595';
```

预期结果：
```
user_id: 099676c8-661e-4875-8dd0-10d42dbcea00
phone: 13678150595
overall_score: 88
creator_score: 88
publisher_score: 88
updated_at: 2026-02-02 20:06:49.11137+08
```
