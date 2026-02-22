# 欢迎使用你的秒哒应用代码包
秒哒应用链接
    URL:https://www.miaoda.cn/projects/app-8htwje2398u9

## 介绍

**剪约** - 专业的视频制作任务对接平台（开发版）

剪约是一个连接视频创作者和需求方的双向赋能平台。每个用户既可以发布视频制作任务，也可以接取任务成为创作者，形成完整的视频制作生态体系。

### 核心特色

- 🎯 **双重身份**：用户可同时作为发布者和创作者
- 🔒 **严格把关**：创作者最多同时接5个任务，每个任务最多15人申请
- ⭐ **信用评分**：基于任务完成质量的双向评分机制
- 💬 **安全聊天**：仅任务匹配成功后开启，避免骚扰
- 🎨 **专业设计**：采用专业蓝配色主题，移动端优先
- 🚀 **开发模式**：无需验证码，直接手机号登录

### 主要功能

#### 需求方功能
- 发布视频制作任务
- 上传参考视频或链接
- 查看申请者作品和信用
- 选择创作者并开始合作
- 验收作品并评价

#### 创作者功能
- 浏览任务广场
- 申请感兴趣的任务
- 展示作品集（最多20个）
- 与需求方沟通细节
- 提交作品等待验收

#### 信用系统
- **创作者信用**：完成率、好评率、按时率
- **发布者信用**：任务完成率、创作者好评率

### 技术架构

- **前端**：React + TypeScript + Tailwind CSS + shadcn/ui
- **后端**：Supabase（数据库 + 认证 + 存储）
- **构建工具**：Vite
- **登录方式**：开发模式 - 手机号直接登录（无需验证码）

## 目录结构

```
├── README.md # 说明文档
├── components.json # 组件库配置
├── index.html # 入口文件
├── package.json # 包管理
├── postcss.config.js # postcss 配置
├── public # 静态资源目录
│   ├── favicon.png # 图标
│   └── images # 图片资源
├── src # 源码目录
│   ├── App.tsx # 入口文件
│   ├── components # 组件目录
│   ├── contexts # 上下文目录
│   ├── db # 数据库配置目录
│   ├── hooks # 通用钩子函数目录
│   ├── index.css # 全局样式
│   ├── layout # 布局目录
│   ├── lib # 工具库目录
│   ├── main.tsx # 入口文件
│   ├── routes.tsx # 路由配置
│   ├── pages # 页面目录
│   ├── services  # 数据库交互目录
│   ├── types   # 类型定义目录
├── tsconfig.app.json  # ts 前端配置文件
├── tsconfig.json # ts 配置文件
├── tsconfig.node.json # ts node端配置文件
└── vite.config.ts # vite 配置文件
```

## 技术栈

Vite、TypeScript、React、Supabase

## 本地开发

### 如何在本地编辑代码？

您可以选择 [VSCode](https://code.visualstudio.com/Download) 或者您常用的任何 IDE 编辑器，唯一的要求是安装 Node.js 和 npm.

### 环境要求

```
# Node.js ≥ 20
# npm ≥ 10
例如：
# node -v   # v20.18.3
# npm -v    # 10.8.2
```

具体安装步骤如下：

### 在 Windows 上安装 Node.js

```
# Step 1: 访问Node.js官网：https://nodejs.org/，点击下载后，会根据你的系统自动选择合适的版本（32位或64位）。
# Step 2: 运行安装程序：下载完成后，双击运行安装程序。
# Step 3: 完成安装：按照安装向导完成安装过程。
# Step 4: 验证安装：在命令提示符（cmd）或IDE终端（terminal）中输入 node -v 和 npm -v 来检查 Node.js 和 npm 是否正确安装。
```

### 在 macOS 上安装 Node.js

```
# Step 1: 使用Homebrew安装（推荐方法）：打开终端。输入命令brew install node并回车。如果尚未安装Homebrew，需要先安装Homebrew，
可以通过在终端中运行如下命令来安装：
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
或者使用官网安装程序：访问Node.js官网。下载macOS的.pkg安装包。打开下载的.pkg文件，按照提示完成安装。
# Step 2: 验证安装：在命令提示符（cmd）或IDE终端（terminal）中输入 node -v 和 npm -v 来检查 Node.js 和 npm 是否正确安装。
```

### 安装完后按照如下步骤操作：

```
# Step 1: 下载代码包
# Step 2: 解压代码包
# Step 3: 用IDE打开代码包，进入代码目录
# Step 4: IDE终端输入命令行，安装依赖：npm i
# Step 5: IDE终端输入命令行，启动开发服务器：npm run dev -- --host 127.0.0.1
```

### 如何开发后端服务？

配置环境变量，安装相关依赖
如需使用数据库，请使用 supabase 官方版本或自行部署开源版本的 Supabase

### 如何配置应用中的三方 API？

具体三方 API 调用方法，请参考帮助文档：[源码导出](https://cloud.baidu.com/doc/MIAODA/s/Xmewgmsq7)，了解更多详细内容。

## 了解更多

您也可以查看帮助文档：[源码导出](https://cloud.baidu.com/doc/MIAODA/s/Xmewgmsq7)，了解更多详细内容。

---

## 🚀 部署上线

### 快速部署（5分钟上线）

查看 [快速部署指南](./QUICK_DEPLOY.md) 了解如何快速将应用部署为网站。

**推荐方案：Vercel（完全免费）**

1. 将代码推送到 GitHub
2. 在 Vercel 导入项目
3. 配置环境变量
4. 点击部署 - 完成！

### 详细部署文档

查看 [完整部署指南](./DEPLOYMENT_GUIDE.md) 了解：

- ✅ Vercel 部署（推荐）
- ✅ Netlify 部署
- ✅ 自建服务器部署
- ✅ 域名配置
- ✅ HTTPS 配置
- ✅ 性能优化
- ✅ 常见问题解决

### 部署前准备

确保您已准备好：

- ✅ Supabase 项目 URL 和 API Key
- ✅ GitHub 账号（用于代码托管）
- ✅ Vercel 账号（免费注册）

### 环境变量配置

部署时需要配置以下环境变量：

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_APP_ID=app-8htwje2398u9
VITE_API_ENV=production
```

详细配置说明请查看 [.env.example](./.env.example) 文件。

---

## 📞 技术支持

如果在部署过程中遇到问题，请查看：

1. [快速部署指南](./QUICK_DEPLOY.md) - 5分钟快速上线
2. [完整部署指南](./DEPLOYMENT_GUIDE.md) - 详细部署文档
3. [常见问题](./DEPLOYMENT_GUIDE.md#常见问题) - 问题排查指南
