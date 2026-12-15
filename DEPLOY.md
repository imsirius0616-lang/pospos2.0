# 部署到 Vercel + Postgres（免费）

## 第一步：上传代码到 GitHub
1. 打开 https://github.com → 新建仓库（Private）
2. 把本文件夹里的所有文件上传到仓库（根目录）

## 第二步：部署到 Vercel
1. 打开 https://vercel.com → 用 GitHub 登录
2. Add New Project → 导入刚才的仓库
3. Framework Preset: Vite
4. Build Command: npm run build
5. Output Directory: dist
6. 点击 Deploy

## 第三步：创建 Postgres 数据库
1. 部署完成后，进入项目 → Storage → Create Database → Postgres
2. 区域选 Singapore 或 Tokyo
3. 计划选 Free
4. 创建后，Vercel 会自动添加 POSTGRES_URL 环境变量

## 第四步：添加环境变量
进入 Settings → Environment Variables，确保有：
- DATABASE_URL = ${POSTGRES_URL}（或从 Storage 页面复制的连接字符串）
- APP_ID = my-personal-os
- APP_SECRET = 随便填一串随机字符（至少 32 位）

## 第五步：初始化数据库表
进入 Storage → 你的数据库 → Console，执行以下 SQL：

```sql
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  "passwordHash" VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  token VARCHAR(64) NOT NULL UNIQUE,
  "userId" BIGINT NOT NULL,
  "expiresAt" TIMESTAMP NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions("userId");

CREATE TABLE IF NOT EXISTS user_states (
  "userId" BIGINT PRIMARY KEY,
  data JSONB NOT NULL,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
```

## 第六步：重新部署
Deployments → 最新一条 → "..." → Redeploy

## 第七步：手机添加到主屏幕
用 iPhone Safari 打开你的 Vercel 网址 → 分享 → 添加到主屏幕

完成！
