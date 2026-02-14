# 快速部署指南 - 5分钟上线

## 🚀 最快部署方式：使用 Vercel（推荐）

### 第一步：准备 Git 仓库

```bash
# 1. 初始化 Git（如果还没有）
git init

# 2. 添加所有文件
git add .

# 3. 提交
git commit -m "准备部署"

# 4. 在 GitHub 创建新仓库后，推送代码
git remote add origin https://github.com/你的用户名/jianyue.git
git branch -M main
git push -u origin main
```

### 第二步：部署到 Vercel

1. **访问 Vercel**
   - 打开 [https://vercel.com](https://vercel.com)
   - 使用 GitHub 账号登录

2. **导入项目**
   - 点击 "Add New..." → "Project"
   - 选择您的 GitHub 仓库
   - 点击 "Import"

3. **配置环境变量**（重要！）
   
   点击 "Environment Variables"，添加：
   
   ```
   VITE_SUPABASE_URL = 您的Supabase项目URL
   VITE_SUPABASE_ANON_KEY = 您的Supabase匿名密钥
   VITE_APP_ID = app-8htwje2398u9
   VITE_API_ENV = production
   ```

4. **点击 Deploy**
   - 等待 2-3 分钟
   - 完成！您的网站已上线

### 第三步：配置 Supabase

1. 登录 [Supabase Dashboard](https://app.supabase.com)
2. 进入您的项目
3. 点击 "Authentication" → "URL Configuration"
4. 添加您的 Vercel 域名到 "Redirect URLs"：
   ```
   https://your-project.vercel.app
   https://your-project.vercel.app/auth/callback
   ```

### 完成！🎉

您的网站现在可以通过 `https://your-project.vercel.app` 访问了！

---

## 📝 获取 Supabase 配置信息

### 在哪里找到 Supabase URL 和 Key？

1. 登录 [Supabase Dashboard](https://app.supabase.com)
2. 选择您的项目
3. 点击左侧菜单的 "Settings"（设置）
4. 点击 "API"
5. 您会看到：
   - **Project URL**：这就是 `VITE_SUPABASE_URL`
   - **anon public**：这就是 `VITE_SUPABASE_ANON_KEY`

复制这两个值，粘贴到 Vercel 的环境变量中。

---

## 🌐 绑定自定义域名（可选）

### 如果您有自己的域名：

1. 在 Vercel 项目页面，点击 "Settings" → "Domains"
2. 输入您的域名（如 `jianyue.com`）
3. 按照提示在域名注册商处添加 DNS 记录：
   ```
   Type: A
   Name: @
   Value: 76.76.21.21
   ```
4. 等待 DNS 生效（10-30分钟）
5. 完成！

---

## 🔄 如何更新网站？

每次修改代码后：

```bash
git add .
git commit -m "更新说明"
git push
```

Vercel 会自动检测并重新部署，无需任何手动操作！

---

## ❓ 遇到问题？

### 常见问题快速解决：

**1. 页面空白**
- 检查环境变量是否正确配置
- 在 Vercel 项目设置中重新检查所有环境变量

**2. 登录不工作**
- 确保在 Supabase 中添加了正确的 Redirect URLs
- 检查 Supabase URL 和 Key 是否正确

**3. 图片上传失败**
- 检查 Supabase Storage 存储桶权限
- 确保存储桶是公开的

**4. 路由刷新后 404**
- 确保 `vercel.json` 文件存在（已包含在项目中）

---

## 📚 详细文档

查看完整的部署指南：[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)

包含：
- Netlify 部署方案
- 自建服务器部署
- 性能优化建议
- 监控和维护指南

---

**需要帮助？** 查看 [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) 获取更多详细信息。
