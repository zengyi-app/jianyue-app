# 剪约平台部署指南

本指南将帮助您将剪约视频制作任务平台部署为可访问的网站。

## 📋 目录

1. [部署前准备](#部署前准备)
2. [方案一：Vercel 部署（推荐）](#方案一vercel-部署推荐)
3. [方案二：Netlify 部署](#方案二netlify-部署)
4. [方案三：自建服务器部署](#方案三自建服务器部署)
5. [域名配置](#域名配置)
6. [常见问题](#常见问题)

---

## 部署前准备

### 1. 确认项目状态

确保您的项目可以在本地正常运行：

```bash
# 安装依赖
npm install

# 本地运行测试
npm run dev

# 构建测试
npm run build
```

### 2. 准备必要信息

- ✅ Supabase 项目 URL 和 API Key
- ✅ 应用 ID：`app-8htwje2398u9`
- ✅ 环境变量配置（见下方）

### 3. 环境变量清单

您需要配置以下环境变量：

```env
# Supabase 配置
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

# 应用配置
VITE_APP_ID=app-8htwje2398u9
VITE_API_ENV=production
```

---

## 方案一：Vercel 部署（推荐）

### 为什么选择 Vercel？

- ✅ 完全免费（个人项目）
- ✅ 自动 HTTPS
- ✅ 全球 CDN 加速
- ✅ 自动部署（Git 推送后自动更新）
- ✅ 零配置，开箱即用

### 部署步骤

#### 步骤 1：准备 Git 仓库

```bash
# 初始化 Git（如果还没有）
git init

# 添加所有文件
git add .

# 提交
git commit -m "准备部署到 Vercel"

# 推送到 GitHub/GitLab/Bitbucket
# 如果还没有远程仓库，先在 GitHub 创建一个新仓库，然后：
git remote add origin https://github.com/你的用户名/jianyue-platform.git
git branch -M main
git push -u origin main
```

#### 步骤 2：注册 Vercel

1. 访问 [https://vercel.com](https://vercel.com)
2. 点击 "Sign Up" 注册账号
3. 建议使用 GitHub 账号登录（方便后续部署）

#### 步骤 3：导入项目

1. 登录后，点击 "Add New..." → "Project"
2. 选择 "Import Git Repository"
3. 授权 Vercel 访问您的 GitHub 仓库
4. 选择 `jianyue-platform` 仓库
5. 点击 "Import"

#### 步骤 4：配置项目

在 "Configure Project" 页面：

**Framework Preset**: Vite（自动检测）

**Root Directory**: `./`（保持默认）

**Build Command**: `npm run build`（保持默认）

**Output Directory**: `dist`（保持默认）

**Environment Variables**（重要！）：

点击 "Environment Variables" 展开，添加以下变量：

| Name | Value |
|------|-------|
| `VITE_SUPABASE_URL` | 您的 Supabase 项目 URL |
| `VITE_SUPABASE_ANON_KEY` | 您的 Supabase Anon Key |
| `VITE_APP_ID` | `app-8htwje2398u9` |
| `VITE_API_ENV` | `production` |

#### 步骤 5：部署

1. 点击 "Deploy" 按钮
2. 等待 2-3 分钟，Vercel 会自动构建和部署
3. 部署成功后，您会看到：
   - ✅ 一个临时域名（如 `jianyue-platform.vercel.app`）
   - ✅ 部署状态：Ready
   - ✅ 访问链接

#### 步骤 6：测试网站

1. 点击 "Visit" 按钮访问您的网站
2. 测试以下功能：
   - ✅ 用户登录/注册
   - ✅ 发布任务
   - ✅ 浏览任务
   - ✅ 申请任务
   - ✅ 聊天功能

### 自动部署配置

配置完成后，每次您推送代码到 GitHub：

```bash
git add .
git commit -m "更新功能"
git push
```

Vercel 会自动检测并重新部署，无需手动操作！

---

## 方案二：Netlify 部署

### 为什么选择 Netlify？

- ✅ 免费额度充足
- ✅ 操作简单
- ✅ 支持自定义域名
- ✅ 自动 HTTPS

### 部署步骤

#### 步骤 1：准备项目

确保项目已推送到 Git 仓库（参考 Vercel 步骤 1）

#### 步骤 2：注册 Netlify

1. 访问 [https://www.netlify.com](https://www.netlify.com)
2. 点击 "Sign Up" 注册
3. 使用 GitHub 账号登录

#### 步骤 3：导入项目

1. 点击 "Add new site" → "Import an existing project"
2. 选择 "Deploy with GitHub"
3. 授权 Netlify 访问您的仓库
4. 选择 `jianyue-platform` 仓库

#### 步骤 4：配置构建设置

**Build command**: `npm run build`

**Publish directory**: `dist`

**Environment variables**（点击 "Advanced" 展开）：

添加以下变量：
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_APP_ID`
- `VITE_API_ENV`

#### 步骤 5：部署

1. 点击 "Deploy site"
2. 等待构建完成
3. 访问生成的域名（如 `jianyue-platform.netlify.app`）

---

## 方案三：自建服务器部署

### 适用场景

- 您有自己的服务器（VPS/云服务器）
- 需要完全控制部署环境
- 需要自定义服务器配置

### 前置要求

- Linux 服务器（Ubuntu 20.04+ 推荐）
- Node.js 18+ 已安装
- Nginx 已安装
- 域名已解析到服务器 IP

### 部署步骤

#### 步骤 1：连接服务器

```bash
ssh root@your_server_ip
```

#### 步骤 2：安装必要软件

```bash
# 更新系统
apt update && apt upgrade -y

# 安装 Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt install -y nodejs

# 安装 Nginx
apt install -y nginx

# 安装 Git
apt install -y git
```

#### 步骤 3：克隆项目

```bash
# 创建项目目录
mkdir -p /var/www
cd /var/www

# 克隆项目
git clone https://github.com/你的用户名/jianyue-platform.git
cd jianyue-platform
```

#### 步骤 4：配置环境变量

```bash
# 创建 .env 文件
nano .env
```

添加以下内容：

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_key
VITE_APP_ID=app-8htwje2398u9
VITE_API_ENV=production
```

保存并退出（Ctrl+X, Y, Enter）

#### 步骤 5：构建项目

```bash
# 安装依赖
npm install

# 构建生产版本
npm run build
```

构建完成后，`dist` 目录包含所有静态文件。

#### 步骤 6：配置 Nginx

```bash
# 创建 Nginx 配置文件
nano /etc/nginx/sites-available/jianyue
```

添加以下配置：

```nginx
server {
    listen 80;
    server_name your_domain.com www.your_domain.com;

    root /var/www/jianyue-platform/dist;
    index index.html;

    # 启用 gzip 压缩
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # 缓存静态资源
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

保存并退出。

#### 步骤 7：启用站点

```bash
# 创建符号链接
ln -s /etc/nginx/sites-available/jianyue /etc/nginx/sites-enabled/

# 测试 Nginx 配置
nginx -t

# 重启 Nginx
systemctl restart nginx
```

#### 步骤 8：配置 HTTPS（使用 Let's Encrypt）

```bash
# 安装 Certbot
apt install -y certbot python3-certbot-nginx

# 获取 SSL 证书
certbot --nginx -d your_domain.com -d www.your_domain.com

# 按提示输入邮箱并同意条款
```

Certbot 会自动配置 HTTPS 并设置自动续期。

#### 步骤 9：设置自动更新脚本（可选）

```bash
# 创建更新脚本
nano /var/www/update-jianyue.sh
```

添加以下内容：

```bash
#!/bin/bash
cd /var/www/jianyue-platform
git pull
npm install
npm run build
echo "部署完成: $(date)" >> /var/log/jianyue-deploy.log
```

保存并设置权限：

```bash
chmod +x /var/www/update-jianyue.sh
```

以后更新网站只需运行：

```bash
/var/www/update-jianyue.sh
```

---

## 域名配置

### 购买域名

推荐域名注册商：
- 阿里云（万网）：[https://wanwang.aliyun.com](https://wanwang.aliyun.com)
- 腾讯云：[https://dnspod.cloud.tencent.com](https://dnspod.cloud.tencent.com)
- GoDaddy：[https://www.godaddy.com](https://www.godaddy.com)
- Namecheap：[https://www.namecheap.com](https://www.namecheap.com)

### Vercel 自定义域名

1. 在 Vercel 项目页面，点击 "Settings" → "Domains"
2. 输入您的域名（如 `jianyue.com`）
3. 点击 "Add"
4. Vercel 会提供 DNS 记录配置说明
5. 在您的域名注册商处添加以下记录：

**A 记录**：
```
Type: A
Name: @
Value: 76.76.21.21
```

**CNAME 记录**（www 子域名）：
```
Type: CNAME
Name: www
Value: cname.vercel-dns.com
```

6. 等待 DNS 生效（通常 10-30 分钟）
7. 返回 Vercel，域名状态会变为 "Valid"

### Netlify 自定义域名

1. 在 Netlify 项目页面，点击 "Domain settings"
2. 点击 "Add custom domain"
3. 输入您的域名
4. 按照提示配置 DNS 记录：

```
Type: A
Name: @
Value: 75.2.60.5
```

### 自建服务器域名配置

在域名注册商处添加 A 记录：

```
Type: A
Name: @
Value: 您的服务器 IP 地址
```

```
Type: A
Name: www
Value: 您的服务器 IP 地址
```

---

## 常见问题

### 1. 部署后页面空白

**原因**：环境变量未正确配置

**解决方案**：
1. 检查所有环境变量是否正确设置
2. 确保 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY` 正确
3. 重新部署

### 2. 登录功能不工作

**原因**：Supabase 重定向 URL 未配置

**解决方案**：
1. 登录 Supabase Dashboard
2. 进入 "Authentication" → "URL Configuration"
3. 在 "Site URL" 添加您的网站域名
4. 在 "Redirect URLs" 添加：
   - `https://your-domain.com`
   - `https://your-domain.com/auth/callback`

### 3. 图片/视频上传失败

**原因**：存储桶权限或 CORS 配置问题

**解决方案**：
1. 检查 Supabase Storage 存储桶是否公开
2. 配置 CORS 允许您的域名
3. 检查存储桶策略是否允许上传

### 4. 路由刷新后 404

**原因**：服务器未配置 SPA 路由回退

**解决方案**：

**Vercel**：创建 `vercel.json`：
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

**Netlify**：创建 `public/_redirects`：
```
/*    /index.html   200
```

**Nginx**：已在配置中包含 `try_files $uri $uri/ /index.html;`

### 5. 构建失败

**常见原因和解决方案**：

```bash
# 清除缓存重新安装
rm -rf node_modules package-lock.json
npm install

# 检查 Node.js 版本（需要 18+）
node -v

# 本地测试构建
npm run build
```

### 6. 性能优化建议

1. **启用 CDN**：Vercel 和 Netlify 自动提供
2. **图片优化**：使用 WebP 格式，压缩图片
3. **代码分割**：React 懒加载已配置
4. **缓存策略**：静态资源设置长期缓存

---

## 监控和维护

### 性能监控

推荐工具：
- Google Analytics（流量分析）
- Sentry（错误监控）
- Vercel Analytics（性能监控）

### 日志查看

**Vercel**：
- 项目页面 → "Deployments" → 选择部署 → "View Function Logs"

**Netlify**：
- 项目页面 → "Deploys" → 选择部署 → "Deploy log"

**自建服务器**：
```bash
# Nginx 访问日志
tail -f /var/log/nginx/access.log

# Nginx 错误日志
tail -f /var/log/nginx/error.log
```

---

## 总结

### 推荐方案对比

| 方案 | 难度 | 成本 | 速度 | 推荐度 |
|------|------|------|------|--------|
| Vercel | ⭐ | 免费 | 极快 | ⭐⭐⭐⭐⭐ |
| Netlify | ⭐ | 免费 | 快 | ⭐⭐⭐⭐ |
| 自建服务器 | ⭐⭐⭐ | 付费 | 中等 | ⭐⭐⭐ |

### 最佳实践

1. **开发环境**：使用 Vercel 预览部署测试
2. **生产环境**：使用 Vercel 主分支自动部署
3. **备份策略**：定期备份 Supabase 数据库
4. **监控告警**：配置错误监控和性能监控
5. **版本管理**：使用 Git 标签管理版本

---

## 需要帮助？

如果在部署过程中遇到问题：

1. 检查本指南的"常见问题"部分
2. 查看 Vercel/Netlify 官方文档
3. 检查浏览器控制台错误信息
4. 查看 Supabase 日志

---

**祝您部署顺利！🎉**

如有任何问题，欢迎随时咨询。
