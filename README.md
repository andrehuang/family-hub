# 小家

我们家自己用的小 app：孕期记录、每日打卡、家务待办、垃圾日历、随时问 AI。
一个纯静态网页（可以"添加到主屏幕"当 app 用），后端是 Supabase，AI 调用放在 Supabase 的函数里。

## 目录

| 位置 | 是什么 |
|---|---|
| `index.html`, `css/`, `js/` | 前端页面，没有构建步骤，改完刷新就生效 |
| `js/config.js` | 后端地址。留空时是演示模式（数据只在本机，AI 不可用） |
| `supabase/schema.sql` | 数据库表和权限 |
| `supabase/functions/ai/index.ts` | AI 后端函数：口述拆分、问答、本周提示 |
| `vendor/` | 两个第三方库的本地副本（Preact + htm、supabase-js） |

## 本地预览

```bash
python3 -m http.server 5187
```

然后打开 http://localhost:5187 。

## 连接后端（一次性，大约 15 分钟）

### 1. Supabase 项目

1. 在 supabase.com 新建项目，Region 选 **Frankfurt (eu-central-1)**。
2. 左侧 **SQL Editor**：把 `supabase/schema.sql` 整段贴进去，Run。
3. 还是在 SQL Editor，把两个人的登录邮箱加进白名单（换成真实邮箱）：

   ```sql
   insert into allowed_emails (email) values ('我的邮箱'), ('她的邮箱');
   ```

4. **Authentication → Users → Add user**：给两个人各建一个账号（邮箱 + 密码），勾选 Auto Confirm User。
5. **Authentication → Sign In / Providers**：关掉 "Allow new users to sign up"。
   （即使不关，白名单以外的账号也读不到任何数据，关掉只是更干净。）

### 2. AI 函数

1. **Edge Functions → Deploy a new function → Via Editor**，函数名填 `ai`，
   把 `supabase/functions/ai/index.ts` 的内容整段贴进去，Deploy。
2. **Edge Functions → Secrets**：新增 `ANTHROPIC_API_KEY`，值是在 Claude Console
   （platform.claude.com，和 claude.ai 是两个账号体系）里创建的 API key。Console 账号里需要有余额。

### 3. 前端连上后端

**Project Settings → API**（或页面顶部的 Connect），复制 Project URL 和 anon / publishable key，
填进 `js/config.js`。这两个值可以公开，数据由数据库的行级权限保护。

### 4. 手机上使用

把这个文件夹发布到任意静态托管（GitHub Pages、Cloudflare Pages 都行）。
在两台 iPhone 上用 Safari 打开网址 → 分享 → 添加到主屏幕 → 用各自的账号登录。

## 关于 AI

- 默认模型是 `claude-opus-5-6`，在 `supabase/functions/ai/index.ts` 顶部的 `MODEL`。换模型或换厂商只改这一个文件。
- 这个模型要求 API 账号保留 30 天数据（零数据保留的账号不能用它）。
- 开了服务端 fallback：模型的安全分类器误拒请求时，API 会自动换一个模型重试。
- 口述内容、最近 7 天的记录和未完成的待办会随每次请求发给模型，用来理解上下文。

## 现在还没有的

- 推送提醒（吃药提醒先用 iPhone「健康」里的「用药」功能，这里只负责打卡）
- Apple Watch / 健康数据导入
- 照片（饮食、孕肚、Mutterpass）
- 情绪量表、厨房库存、行政事项时间线
