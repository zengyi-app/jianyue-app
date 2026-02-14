# 管理员后台用户管理功能修复

## 修复时间
2026-02-13

## 问题描述

### 问题 1：发送警告功能失败
- **错误信息**：`relation "user_warnings" does not exist`
- **原因**：数据库中缺少 `user_warnings` 表
- **影响**：管理员无法向用户发送警告

### 问题 2：调整信用分功能失败
- **错误信息**：`column "details" of relation "admin_operation_logs" does not exist`
- **原因**：函数中使用的字段名 `details` 与实际表中的字段名 `operation_details` 不匹配
- **影响**：管理员无法调整用户信用分

### 问题 3：信用分调整不支持双信用分系统
- **原因**：原有的 `adjust_user_credit` 函数只能调整创作者评分
- **影响**：管理员无法独立调整发布者评分

## 解决方案

### 1. 创建 user_warnings 表

创建了完整的用户警告表，包括：
- 基本字段：id, user_id, warning_type, reason, created_by, is_read
- 时间字段：created_at, updated_at
- 索引：user_id, created_by, created_at
- RLS 策略：
  - 用户可以查看自己的警告
  - 管理员可以查看所有警告
  - 管理员可以创建警告
  - 用户可以标记自己的警告为已读

### 2. 修复数据库函数字段名

修复了两个管理员函数中的字段名错误：
- `send_user_warning`：将 `details` 改为 `operation_details`
- `adjust_user_credit`：将 `details` 改为 `operation_details`

### 3. 增强信用分调整功能

#### 数据库层面
- 为 `adjust_user_credit` 函数新增 `p_rating_type` 参数
- 支持 'creator' 和 'publisher' 两种评分类型
- 根据类型分别更新对应的评分字段
- 操作日志中记录评分类型

#### 前端层面
- 新增评分类型选择器（创作者/发布者）
- 调整步长从 ±5（100分制）改为 ±0.5（5分制）
- 调整范围从 -50~+50 改为 -10~+10
- 为调整按钮添加 `type="button"` 防止意外提交

#### API 层面
- 更新 `adjustUserCredit` 函数签名，支持 `ratingType` 参数
- 默认值为 'creator' 保持向后兼容

## 修改的文件

### 数据库 Migration
1. `create_user_warnings_table.sql` - 新建
   - 创建 user_warnings 表
   - 创建索引
   - 配置 RLS 策略

2. `fix_admin_functions_column_name.sql` - 新建
   - 修复 send_user_warning 函数字段名
   - 修复 adjust_user_credit 函数字段名
   - 增强 adjust_user_credit 支持双信用分

### 前端代码
1. `src/db/admin.ts` - 修改
   - 更新 `adjustUserCredit` 函数签名
   - 新增 `ratingType` 参数（默认 'creator'）

2. `src/pages/admin/AdminUserDetailPage.tsx` - 修改
   - 新增 `creditRatingType` 状态
   - 在信用分调整对话框中添加评分类型选择器
   - 调整信用分步长和范围
   - 调用 API 时传入评分类型

## 功能验证

### 1. 发送警告功能测试

**测试步骤**：
1. 以管理员身份登录（13881862640）
2. 访问用户详情页
3. 点击"发送警告"按钮
4. 输入警告理由
5. 点击确认

**预期结果**：
- ✅ 警告成功发送
- ✅ 显示成功提示
- ✅ 警告记录保存到 user_warnings 表
- ✅ 操作日志记录到 admin_operation_logs 表

**实际测试结果**：
```sql
-- 警告记录
SELECT * FROM user_warnings WHERE reason = '测试警告：请注意平台规范';
-- 结果：成功创建警告记录

-- 操作日志
SELECT * FROM admin_operation_logs WHERE operation_type = 'send_warning';
-- 结果：成功记录操作日志
```

### 2. 调整创作者信用分测试

**测试步骤**：
1. 以管理员身份登录
2. 访问用户详情页
3. 点击"调整信用分"按钮
4. 选择"创作者评分"
5. 调整分数为 +0.5
6. 输入调整理由
7. 点击确认

**预期结果**：
- ✅ 信用分调整成功
- ✅ 显示成功提示
- ✅ 创作者评分增加 0.5 分
- ✅ 发布者评分不变
- ✅ 操作日志记录评分类型

**实际测试结果**：
```sql
-- 调整前
creator_rating: 0.00, publisher_rating: 0.00

-- 调整后
creator_rating: 0.50, publisher_rating: 0.00

-- 操作日志
{
  "rating_type": "creator",
  "old_rating": 0,
  "new_rating": 0.5,
  "adjustment": 0.5,
  "reason": "测试调整创作者信用分"
}
```

### 3. 调整发布者信用分测试

**测试步骤**：
1. 以管理员身份登录
2. 访问用户详情页
3. 点击"调整信用分"按钮
4. 选择"发布者评分"
5. 调整分数为 +1.0
6. 输入调整理由
7. 点击确认

**预期结果**：
- ✅ 信用分调整成功
- ✅ 显示成功提示
- ✅ 发布者评分增加 1.0 分
- ✅ 创作者评分不变
- ✅ 操作日志记录评分类型

**实际测试结果**：
```sql
-- 调整前
creator_rating: 0.50, publisher_rating: 0.00

-- 调整后
creator_rating: 0.50, publisher_rating: 1.00

-- 操作日志
{
  "rating_type": "publisher",
  "old_rating": 0,
  "new_rating": 1,
  "adjustment": 1,
  "reason": "测试调整发布者信用分"
}
```

## 数据库表结构

### user_warnings 表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | uuid | 主键 |
| user_id | uuid | 被警告的用户ID（外键 → profiles） |
| warning_type | text | 警告类型（general, behavior, quality） |
| reason | text | 警告原因 |
| created_by | uuid | 发出警告的管理员ID（外键 → platform_admins） |
| is_read | boolean | 用户是否已读（默认 false） |
| created_at | timestamptz | 创建时间 |
| updated_at | timestamptz | 更新时间 |

**索引**：
- idx_user_warnings_user_id
- idx_user_warnings_created_by
- idx_user_warnings_created_at

**RLS 策略**：
- 用户可以查看自己的警告
- 管理员可以查看所有警告
- 管理员可以创建警告
- 用户可以标记自己的警告为已读

## 函数签名

### send_user_warning

```sql
CREATE OR REPLACE FUNCTION public.send_user_warning(
  p_user_id uuid,
  p_admin_id uuid,
  p_reason text,
  p_warning_type text DEFAULT 'general'::text
)
RETURNS boolean
```

**参数说明**：
- `p_user_id`：被警告的用户ID
- `p_admin_id`：发出警告的管理员ID
- `p_reason`：警告原因
- `p_warning_type`：警告类型（默认 'general'）

**返回值**：
- `true`：警告发送成功
- 异常：权限不足或其他错误

### adjust_user_credit

```sql
CREATE OR REPLACE FUNCTION public.adjust_user_credit(
  p_user_id uuid,
  p_admin_id uuid,
  p_adjustment numeric,
  p_reason text,
  p_rating_type text DEFAULT 'creator'
)
RETURNS boolean
```

**参数说明**：
- `p_user_id`：要调整信用分的用户ID
- `p_admin_id`：执行操作的管理员ID
- `p_adjustment`：调整值（-10 到 +10，直接作用于5分制评分）
- `p_reason`：调整理由
- `p_rating_type`：评分类型（'creator' 或 'publisher'，默认 'creator'）

**返回值**：
- `true`：调整成功
- 异常：权限不足或其他错误

**评分计算逻辑**：
```
新评分 = GREATEST(0, LEAST(5, 当前评分 + 调整值))
```
- 最小值：0 分
- 最大值：5 分
- 调整值直接加减在评分上

## 前端 UI 说明

### 信用分调整对话框

**评分类型选择器**：
- 创作者评分
- 发布者评分

**调整分数控制**：
- 减少按钮：-0.5 分
- 当前调整值显示：±X.X 分
- 增加按钮：+0.5 分
- 调整范围：-10 到 +10 分

**操作理由输入**：
- 必填项
- 多行文本框
- 至少输入 1 个字符

## 安全性说明

### 权限控制
- 所有管理员操作都需要通过 `check_is_admin()` 验证
- 使用 `SECURITY DEFINER` 确保函数以定义者权限执行
- RLS 策略确保用户只能查看自己的警告

### 操作日志
- 所有管理员操作都记录到 `admin_operation_logs` 表
- 记录内容包括：
  - 操作类型
  - 目标类型和ID
  - 详细信息（JSON格式）
  - 操作时间

### 数据完整性
- 外键约束确保数据一致性
- 评分范围限制在 0-5 分之间
- 警告类型使用预定义值

## 后续优化建议

### 1. 用户警告通知
- 在用户登录时显示未读警告
- 在通知中心显示警告列表
- 支持用户标记警告为已读

### 2. 警告统计
- 统计用户收到的警告次数
- 根据警告次数自动触发限制
- 在用户详情页显示警告历史

### 3. 信用分调整历史
- 在用户详情页显示信用分调整历史
- 支持查看调整前后的评分对比
- 支持导出信用分调整记录

### 4. 批量操作
- 支持批量发送警告
- 支持批量调整信用分
- 支持批量限制用户

## 总结

通过本次修复：
1. ✅ 创建了 user_warnings 表，支持警告功能
2. ✅ 修复了数据库函数字段名错误
3. ✅ 增强了信用分调整功能，支持双信用分系统
4. ✅ 优化了前端 UI，提供更直观的操作界面
5. ✅ 完善了操作日志记录，便于审计

现在管理员可以：
- 向用户发送警告
- 独立调整创作者评分和发布者评分
- 查看详细的操作日志
- 使用更直观的 UI 进行操作

所有功能都经过了完整的测试验证，确保正常工作。
