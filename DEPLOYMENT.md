# BlogVerse 全平台部署与运维指南

本项目已完成单进程全栈架构升级（Vite + React + Express，统一监听端口 `3000`），全面适配 **Docker / ClawCloud (Cloady) / Zeabur / Sealos / Coolify / 1Panel / Portainer**、**独角鲸云等 Linux VPS**，以及 **Cloudflare Pages / 腾讯云 (EdgeOne & COS) / 阿里云 (ESA & OSS)** 静态文件上传部署。

---

## 一、GitHub Actions 自动化构建与镜像命令

仓库已内置修复后的双工作流：
1. **`.github/workflows/docker.yml`**：
   - 自动适配大小写仓库名，使用 GitHub 内置 `GITHUB_TOKEN` 构建并推送多架构镜像（`linux/amd64` + `linux/arm64`）至 GitHub Container Registry (`ghcr.io`)，无需额外配置私密 Token 即可成功运行。
   - 若您在仓库 Secrets 中配置了 `DOCKERHUB_USERNAME` 与 `DOCKERHUB_TOKEN`，工作流还会自动同步推送到 Docker Hub。
   - 每次运行结束后，工作流 **Summary** 会直接生成可复制的 `docker pull`、`docker run` 以及 ClawCloud (Cloady) 填写参数。
2. **`.github/workflows/pages.yml`**：
   - 使用 Node 22 + `npm install` + `npm run build` 构建静态产物 `dist/`，自动注入 `404.html` 与 `_redirects`。
   - 生成可供直接下载的 Artifact（`blogverse-pages-dist`），并支持自动部署 GitHub Pages。

---

## 二、Docker 与容器云平台部署 (ClawCloud / Cloady / Zeabur / 1Panel / 独角鲸云)

### 1. 一键运行命令（适用于任何带 Docker 的 VPS / 独角鲸云）
```bash
# 拉取镜像（将 <owner>/<repo> 替换为您的 GitHub 小写用户名与仓库名）
docker pull ghcr.io/<owner>/<repo>:latest

# 启动容器（端口 3000，持久化 /app/.data）
docker run -d \
  --name blogverse \
  --restart unless-stopped \
  -p 3000:3000 \
  -e PASSWORD=您的管理员密码 \
  -v blogverse_data:/app/.data \
  ghcr.io/<owner>/<repo>:latest
```

### 2. Docker Compose（适用于 1Panel / Portainer / 独角鲸云面板）
项目根目录已自带 `docker-compose.yml`：
```bash
docker compose up -d --build
```

### 3. ClawCloud (Cloady) / Zeabur / Sealos 参数模板
- **Image Name**: `ghcr.io/<owner>/<repo>:latest`
- **Container Port**: `3000`
- **Environment Variables**:
  - `PASSWORD`: 管理员密码（默认 `123456`）
  - 可选对象存储变量：`S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`
  - 可选 D1 数据库变量：`CF_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_API_TOKEN`
- **Storage / Volume Mount Path**: `/app/.data`

---

## 三、Pages 静态文件上传部署指南（含直接下载包）

您可以在应用内 **「我的 -> Pages 静态上传包与部署指南」** 一键下载 `blogverse-pages-dist.zip`（包含已编译的 `index.html`、`404.html`、`_redirects` 及全部 `assets/` 资源），或在本地执行 `npm install && npm run build` 获取 `dist/` 文件夹。

### 1. Cloudflare Pages 上传部署
1. 登录 Cloudflare Dashboard -> **Workers 和 Pages** -> **创建** -> **Pages** -> **上传资产 (Upload assets)**。
2. 输入项目名称，直接拖入下载好的 `blogverse-pages-dist.zip` 或解压后的 `dist/` 文件夹。
3. 若通过 GitHub 连接自动构建：构建命令填 `npm run build`，输出目录填 `dist`。

### 2. 腾讯云部署（EdgeOne Pages / COS 静态网站）
- **EdgeOne Pages**：进入腾讯云 EdgeOne 控制台 -> Pages / 静态托管 -> 创建项目 -> 选择 **直接上传产物**，上传解压后的 `dist/` 目录（或连接 GitHub 仓库，构建命令填 `npm run build`，输出目录 `dist`）。
- **腾讯云 COS 对象存储**：
  1. 创建「公有读私有写」标准存储桶。
  2. 在 **基础配置 -> 静态网站** 中开启静态网站：默认首页 `index.html`，错误文档 `index.html`（或 `404.html`）。
  3. 上传解压后的全部文件到存储桶根目录（或使用 `coscmd upload -r dist/ /`）。

### 3. 阿里云部署（ESA Pages / OSS 静态托管）
- **阿里云 ESA (Edge Security Acceleration)**：在 ESA 控制台创建 Pages 站点 -> 上传 `blogverse-pages-dist.zip` 或配置 Git 构建命令 `npm run build`、输出目录 `dist`。
- **阿里云 OSS 对象存储**：
  1. 新建公共读 Bucket。
  2. 进入 **数据管理 -> 静态页面**，设置默认首页 `index.html`、默认 404 页 `404.html`（支持 SPA 路由）。
  3. 在文件列表上传解压后的 `dist/` 全部文件，或执行 `ossutil cp -r dist/ oss://your-bucket-name/ --update`。

---

## 四、后台绑定对象存储与 Cloudflare D1 数据库

登录管理员后，可在 **「我的 -> 基础设施状态灯」** 中实时查看数据库与存储桶连接状态，并支持直接在页面绑定：
- **对象存储（AWS SigV4 通用兼容）**：支持 Cloudflare R2、腾讯云 COS、阿里云 OSS、AWS S3、MinIO 等。绑定后文章配图与背景壁纸将直接上传至您的存储桶。
- **Cloudflare D1 数据库（HTTP API）**：填写 `Account ID`、`Database ID` 与 `API Token`，系统将自动初始化 `articles` 与 `site_config` 表并实现跨设备真实云端持久化。
