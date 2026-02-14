# 部署前检查清单

在部署之前，请确保完成以下所有检查项：

## ✅ 代码准备

- [ ] 代码已在本地测试通过
- [ ] 运行 `npm run build` 构建成功
- [ ] 运行 `npm run lint` 无错误
- [ ] 所有功能正常工作

## ✅ Git 仓库

- [ ] 代码已推送到 GitHub/GitLab/Bitbucket
- [ ] `.gitignore` 文件已配置（不包含 `.env` 文件）
- [ ] README.md 已更新

## ✅ Supabase 配置

- [ ] Supabase 项目已创建
- [ ] 数据库表已创建（通过迁移脚本）
- [ ] 存储桶已创建：
  - [ ] `app-8htwje2398u9_videos`（视频存储）
  - [ ] `app-8htwje2398u9_images`（图片存储）
  - [ ] `app-8htwje2398u9_chat_media`（聊天媒体）
- [ ] 存储桶权限已设置为公开
- [ ] RLS 策略已配置
- [ ] Edge Functions 已部署：
  - [ ] `send_sms_code`（发送验证码）
  - [ ] `verify_sms_code`（验证验证码）
  - [ ] `submit-rating`（提交评价）
  - [ ] `calculate-credit-score`（计算信用分）

## ✅ 环境变量

已准备好以下环境变量的值：

- [ ] `VITE_SUPABASE_URL`（从 Supabase Dashboard > Settings > API 获取）
- [ ] `VITE_SUPABASE_ANON_KEY`（从 Supabase Dashboard > Settings > API 获取）
- [ ] `VITE_APP_ID`（固定值：`app-8htwje2398u9`）
- [ ] `VITE_API_ENV`（固定值：`production`）

## ✅ 部署平台选择

选择一个部署平台：

- [ ] **Vercel**（推荐，完全免费）
- [ ] **Netlify**（免费，备选方案）
- [ ] **自建服务器**（需要服务器和域名）

## ✅ Vercel 部署步骤

如果选择 Vercel：

- [ ] 已注册 Vercel 账号
- [ ] 已授权 Vercel 访问 GitHub
- [ ] 已导入项目到 Vercel
- [ ] 已在 Vercel 配置所有环境变量
- [ ] 已点击 Deploy 按钮
- [ ] 部署成功，获得临时域名

## ✅ Supabase 回调配置

部署成功后：

- [ ] 在 Supabase Dashboard > Authentication > URL Configuration 中添加：
  - [ ] Site URL：`https://your-domain.vercel.app`
  - [ ] Redirect URLs：`https://your-domain.vercel.app/auth/callback`

## ✅ 功能测试

在生产环境测试以下功能：

- [ ] 用户注册/登录
- [ ] 发布任务
- [ ] 浏览任务广场
- [ ] 申请任务
- [ ] 上传作品到作品集
- [ ] 聊天功能
- [ ] 提交作品
- [ ] 审核作品
- [ ] 评价系统
- [ ] 信用分显示

## ✅ 性能检查

- [ ] 页面加载速度正常（< 3秒）
- [ ] 图片和视频能正常加载
- [ ] 移动端显示正常
- [ ] 桌面端显示正常

## ✅ 域名配置（可选）

如果需要自定义域名：

- [ ] 已购买域名
- [ ] 已在 Vercel 添加自定义域名
- [ ] 已在域名注册商配置 DNS 记录
- [ ] DNS 已生效
- [ ] HTTPS 证书已自动配置

## ✅ 监控和维护

- [ ] 已配置错误监控（可选）
- [ ] 已配置性能监控（可选）
- [ ] 已设置备份策略
- [ ] 已记录管理员账号信息

---

## 🎉 部署完成

当所有检查项都完成后，恭喜您！您的剪约平台已成功上线！

### 下一步

1. 分享您的网站链接给用户
2. 收集用户反馈
3. 持续优化和改进
4. 定期备份数据

### 需要帮助？

- 查看 [快速部署指南](./QUICK_DEPLOY.md)
- 查看 [完整部署指南](./DEPLOYMENT_GUIDE.md)
- 查看 [常见问题](./DEPLOYMENT_GUIDE.md#常见问题)

---

**祝您部署顺利！** 🚀
