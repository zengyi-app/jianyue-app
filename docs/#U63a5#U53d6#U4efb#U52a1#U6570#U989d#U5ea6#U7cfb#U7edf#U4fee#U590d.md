# 接取任务数额度系统说明

## 额度占用逻辑

### 正确的业务逻辑
创作者的"同时接取任务数"额度（最多5个）应该在**任务匹配成功**时才占用，而不是在申请时占用。

- ✅ **申请任务**：不占用额度（创作者可以申请多个任务）
- ✅ **申请被接受**：占用额度（任务匹配成功，开始工作）
- ✅ **申请被拒绝**：不需要释放额度（因为申请时没占用）
- ✅ **任务完成**：释放额度（双方确认完成后）

### 为什么这样设计？
1. **申请阶段**：创作者可以同时申请多个任务，增加匹配机会
2. **匹配阶段**：只有被接受的任务才占用额度，确保创作者不会同时进行超过5个任务
3. **完成阶段**：任务完成后释放额度，创作者可以接取新任务

## 完整的额度管理流程

### 1. 创作者申请任务
```typescript
// createApplication 函数
export const createApplication = async (application: ...) => {
  // 插入申请记录
  const { data, error } = await supabase
    .from('task_applications')
    .insert(application)
    .select()
    .maybeSingle();
  
  // 增加任务的申请数量
  await supabase.rpc('increment_applications_count', { task_id: application.task_id });
  
  // 注意：申请时不占用创作者额度，只有被接受后才占用
  
  return data as TaskApplication;
};
```

**结果**：
- 任务的 `applications_count` +1
- 创作者的 `current_tasks_count` 不变（不占用额度）

### 2. 发布者接受申请（任务匹配成功）
```typescript
// handleAcceptApplication 函数
const handleAcceptApplication = async (application: TaskApplication) => {
  // 更新申请状态为已接受
  await updateApplication(application.id, { status: 'accepted' });

  // 更新任务状态为进行中
  await updateTask(id, {
    status: 'in_progress',
    selected_creator_id: application.creator_id,
  });

  // 占用创作者的任务额度（匹配成功后才占用）
  await occupyCreatorQuota(application.creator_id);
  
  // 发送通知...
};
```

**结果**：
- 申请状态变为 accepted
- 任务状态变为 in_progress
- 创作者的 `current_tasks_count` +1（占用额度）

### 3. 发布者拒绝申请
```typescript
// handleRejectApplication 函数
const handleRejectApplication = async (application: TaskApplication) => {
  // 更新申请状态为已拒绝
  await updateApplication(application.id, { status: 'rejected' });

  // 释放任务申请额度（不释放创作者额度，因为申请时没占用）
  await releaseApplicationQuota(id);
  
  // 发送通知...
};
```

**结果**：
- 申请状态变为 rejected
- 任务的 `applications_count` -1
- 创作者的 `current_tasks_count` 不变（因为申请时没占用）

### 4. 任务完成（双方确认）
```typescript
// confirmTask 函数
export const confirmTask = async (taskId: string, role: 'publisher' | 'creator') => {
  // 获取任务信息...
  // 验证权限...
  
  // 更新确认状态
  const updates: Partial<Task> = role === 'publisher' 
    ? { publisher_confirmed: true }
    : { creator_confirmed: true };

  // 检查是否双方都确认了
  const bothConfirmed = role === 'publisher' 
    ? task.creator_confirmed 
    : task.publisher_confirmed;

  // 如果双方都确认，更新任务状态为已完成
  if (bothConfirmed) {
    updates.status = 'completed';
  }

  // 更新任务
  const { data, error } = await supabase
    .from('tasks')
    .update(updates)
    .eq('id', taskId)
    .select()
    .maybeSingle();
  
  // 如果任务完成，释放创作者的额度
  if (bothConfirmed && task.selected_creator_id) {
    await supabase.rpc('decrement_creator_tasks_count', { creator_id: task.selected_creator_id });
  }
  
  return data as Task;
};
```

**结果**：
- 任务状态变为 completed
- 创作者的 `current_tasks_count` -1（释放额度）

## 数据库函数

### 增加创作者任务数
```sql
CREATE OR REPLACE FUNCTION increment_creator_tasks_count(creator_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE profiles
  SET current_tasks_count = current_tasks_count + 1
  WHERE id = creator_id;
END;
$$;
```

**调用时机**：接受申请时（任务匹配成功）

### 减少创作者任务数
```sql
CREATE OR REPLACE FUNCTION decrement_creator_tasks_count(creator_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE profiles
  SET current_tasks_count = GREATEST(current_tasks_count - 1, 0)
  WHERE id = creator_id;
END;
$$;
```

**调用时机**：任务完成时（双方确认）

## API 函数

### occupyCreatorQuota - 占用创作者额度
```typescript
export const occupyCreatorQuota = async (creatorId: string) => {
  const { error } = await supabase.rpc('increment_creator_tasks_count', { creator_id: creatorId });
  if (error) throw error;
};
```

**用途**：接受申请时调用，占用创作者的任务额度

### releaseApplicationQuota - 释放任务申请额度
```typescript
export const releaseApplicationQuota = async (taskId: string) => {
  // 减少任务的申请数量
  const { error: taskError } = await supabase.rpc('decrement_applications_count', { task_id: taskId });
  if (taskError) throw taskError;
  
  // 注意：拒绝申请时不需要释放创作者额度，因为申请时没有占用
};
```

**用途**：拒绝申请时调用，只释放任务的申请额度

## 额度显示

### 个人中心显示
```typescript
<div className="flex items-center justify-between">
  <span className="text-muted-foreground">同时接取任务数</span>
  <Badge variant={profileData.current_tasks_count >= 5 ? 'destructive' : 'secondary'}>
    {profileData.current_tasks_count}/5
  </Badge>
</div>
```

- 显示创作者当前正在进行的任务数量
- 当 `current_tasks_count` < 5 时，显示为灰色
- 当 `current_tasks_count` >= 5 时，显示为红色，提示已达上限

## 测试场景

### 场景1：正常申请和匹配
1. 创作者A申请任务1 → `current_tasks_count` = 0（申请不占用额度）
2. 发布者接受申请 → `current_tasks_count` = 1（匹配成功，占用额度）
3. 双方确认完成 → `current_tasks_count` = 0（释放额度）

### 场景2：申请被拒绝
1. 创作者A申请任务1 → `current_tasks_count` = 0（申请不占用额度）
2. 发布者拒绝申请 → `current_tasks_count` = 0（拒绝不需要释放额度）
3. 创作者A可以继续申请其他任务

### 场景3：多个申请
1. 创作者A申请任务1、2、3 → `current_tasks_count` = 0（申请不占用额度）
2. 任务1被接受 → `current_tasks_count` = 1
3. 任务2被接受 → `current_tasks_count` = 2
4. 任务3被拒绝 → `current_tasks_count` = 2（拒绝不影响额度）
5. 任务1完成 → `current_tasks_count` = 1
6. 任务2完成 → `current_tasks_count` = 0

### 场景4：达到上限
1. 创作者A有5个正在进行的任务 → `current_tasks_count` = 5
2. 创作者A可以继续申请新任务（申请不占用额度）
3. 但新申请被接受时，系统应该检查额度（需要在接受申请前验证）
4. 完成1个任务 → `current_tasks_count` = 4
5. 新申请可以被接受 → `current_tasks_count` = 5

## 注意事项

1. **申请阶段不占用额度**：创作者可以同时申请多个任务，增加匹配机会
2. **匹配成功才占用额度**：只有被接受的任务才占用额度，确保不会超过5个同时进行的任务
3. **拒绝不需要释放额度**：因为申请时没有占用，拒绝时也不需要释放
4. **完成时释放额度**：任务完成后释放额度，创作者可以接取新任务
5. **原子性保证**：所有额度操作都使用数据库 RPC 函数，确保原子性
6. **边界保护**：使用 `GREATEST` 函数防止数量变成负数

## 相关文件

- `src/db/api.ts` - API 函数实现
  - `createApplication` - 创建申请（不占用额度）
  - `occupyCreatorQuota` - 占用创作者额度（接受申请时）
  - `releaseApplicationQuota` - 释放任务申请额度（拒绝申请时）
  - `confirmTask` - 确认任务完成（释放创作者额度）
- `src/pages/TaskDetailPage.tsx` - 任务详情页
  - `handleAcceptApplication` - 接受申请（占用额度）
  - `handleRejectApplication` - 拒绝申请（不释放额度）
  - `handleConfirmTask` - 确认完成（释放额度）
- `src/pages/ProfilePage.tsx` - 个人中心（额度显示）
- `supabase/migrations/` - 数据库迁移文件

## 未来优化

可能的优化方向：
1. **接受申请前验证额度**：在接受申请前检查创作者是否已达上限
2. **额度预警通知**：当创作者额度接近上限时发送通知
3. **额度变更历史**：记录额度的增加和减少历史
4. **额度使用统计**：统计创作者的额度使用情况
5. **临时额度提升**：支持临时提升额度上限

