# BlogVerse 全平台部署与运维指南

本项目已完成全面兼容改造，同时支持 **GitHub Pages**、**Cloudflare Pages（Git 自动拉取 + Functions 全栈 + 直接上传）**、**腾讯云 (EdgeOne / COS)**、**阿里云 (ESA / OSS)**、**Docker / ClawCloud (Cloady) / Zeabur / 1Panel / 独角鲸云 VPS**，以及 **Vercel / Netlify**。

---

## 一、GitHub Pages 一键自动部署指南

仓库已内置优化后的 `.github/workflows/pages.yml`，完美解决子路径资源 404 与 SPA 刷新白屏问题：

### 操作步骤
1. 将代码推送到您的 GitHub 仓库（`main` 或 `master` 分支）。
2. 进入 GitHub 仓库页面 → **Settings（设置）** → **Pages**。
3. 在 **Build and deployment → Source** 中选择 **GitHub Actions**。
4. 触发方式：推送任意提交，或进入 **Actions → Deploy GitHub Pages & Build Cloud Pages Bundle → Run workflow**。
5. 部署成功后，访问 `https://<您的用户名>.github.io/<仓库名>/` 即可使用（若绑定了自定义域名也会自动适配根路径 `/`）。

### 已内置的 GitHub Pages 兼容修复
- 自动探测仓库子路径并注入 `VITE_BASE_URL=/<repo>/`，所有 JS/CSS/图标均走相对基路径加载。
- 自动生成 `404.html`（SPA 路由回退）与 `.nojekyll`（防止 `_` 开头文件被 Jekyll 忽略）。
- 在 Workflow 的 **Artifacts** 中同时输出一份根路径打包产物 `blogverse-pages-dist`，可直接下载上传到 Cloudflare / 腾讯云 / 阿里云。

---

## 二、Cloudflare Pages 部署指南（已彻底修复拉取/构建失败）

### 为什么此前在 CF 拉取 GitHub 构建 Pages 会失败？已全部修复：
1. **移除冲突的旧 `bun.lock`**：旧模板遗留的 `bun.lock` 会触发 Cloudflare Pages 自动运行 `bun install --frozen-lockfile`，导致与新版 `package.json` 冲突报错；现已删除并统一为标准 `npm`。
2. **锁定 Node 22 环境**：已添加 `.node-version`、`.nvmrc` 与 `package.json` `engines` 字段，确保 CF 构建机自动启用 Node 22（不再因默认旧 Node 版本报错）。
3. **清理无效绑定配置**：提供干净的 `wrangler.jsonc`（仅指定 `pages_build_output_dir: "./dist"`），不硬编码不存在的 D1/R2 ID，拉取构建零报错。
4. **内置无依赖 Pages Functions (`/functions/api/*`)**：直接支持 `/api/health`、`/api/status`、`/api/auth`、`/api/sync` 与 `/api/upload`。

### 方式 A：Cloudflare Pages 关联 GitHub 自动拉取构建
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers 和 Pages** → **创建** → **Pages** → **连接到 Git**。
2. 选择您的 GitHub 仓库，配置构建参数：
   - **构建命令 (Build command)**：`npm run build`
   - **构建输出目录 (Build output directory)**：`dist`
   - **环境变量（可选）**：`PASSWORD=您的管理员密码`（默认 `123456`）
3. 点击 **保存并部署**，即可自动拉取并成功上线。
4. **绑定全栈存储（可选）**：部署后进入 Pages 项目 → **设置 → 函数 (Functions)**：
   - **D1 数据库绑定**：变量名填 `DB`，关联您创建的 D1 数据库（首次访问自动建表）。
   - **R2 存储桶绑定**：变量名填 `BUCKET`，关联您的 R2 存储桶（文章配图自动持久化）。
   - **KV 命名空间绑定**（可选备选）：变量名填 `KV`。

### 方式 B：Cloudflare Pages 直接上传 ZIP / 文件夹
1. 在应用内 **「我的 → Pages 静态上传包与部署指南」** 点击 **下载 Pages 上传包 (.zip)**（或从 GitHub Actions Artifacts 下载 `blogverse-pages-dist`）。
2. 在 CF Dashboard 选择 **Workers 和 Pages → 创建 → Pages → 上传资产 (Upload assets)**，拖入 ZIP 即可发布。

---

## 三、腾讯云部署指南（EdgeOne Pages / COS）

- **腾讯云 EdgeOne Pages（推荐）**：
  - 关联 Git 仓库：构建命令填 `npm run build`，输出目录填 `dist`，Node 版本选 `22`。
  - 直接上传：下载应用内导出的 `blogverse-pages-dist.zip` 解压后整包上传。
- **腾讯云 COS 静态网站**：
  1. 创建「公有读私有写」存储桶。
  2. 开启 **基础配置 → 静态网站**：默认首页 `index.html`，错误文档 `404.html`。
  3. 上传解压后的全部文件至存储桶根目录，或运行 `coscmd upload -r dist/ /`。

---

## 四、阿里云部署指南（ESA Pages / OSS）

- **阿里云 ESA (Edge Security Acceleration)**：
  - 创建 Pages 项目，构建命令填 `npm run build`，输出目录填 `dist`；或直接上传静态产物。
- **阿里云 OSS 静态页面**：
  1. 新建公共读 Bucket。
  2. 在 **数据管理 → 静态页面** 设置默认首页 `index.html`，默认 404 页 `404.html`。
  3. 上传 `dist/` 全部文件至根目录，或运行 `ossutil cp -r dist/ oss://your-bucket-name/ --update`。

---

## 五、Docker / ClawCloud (Cloady) / Zeabur / 独角鲸云 VPS

### 1. GitHub Actions 自动镜像构建
`.github/workflows/docker.yml` 使用仓库内置 `GITHUB_TOKEN` 自动构建 `linux/amd64` + `linux/arm64` 多架构镜像并推送至 `ghcr.io/<小写用户名>/<小写仓库名>:latest`（无需额外配置 Secret，若配置了 `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` 则同步双推），并在 Summary 输出一键命令。

### 2. Docker / 独角鲸云 / VPS 一键运行
```bash
docker pull ghcr.io/<owner>/<repo>:latest
docker run -d \
  --name blogverse \
  --restart unless-stopped \
  -p 3000:3000 \
  -e PASSWORD=123456 \
  -v blogverse_data:/app/.data \
  ghcr.io/<owner>/<repo>:latest
```

### 3. Docker Compose（1Panel / Portainer）
```bash
docker compose up -d --build
```

### 4. ClawCloud (Cloady) / Zeabur / Sealos 参数
- **镜像地址**：`ghcr.io/<owner>/<repo>:latest`
- **容器端口**：`3000`
- **环境变量**：`PASSWORD=您的密码`（可选：`S3_*` 对象存储、`CF_*` D1 数据库）
- **持久化路径**：`/app/.data`

---

## 六、Vercel 与 Netlify 一键部署

- **Vercel**：仓库已内置 `vercel.json`，导入 GitHub 仓库后无需改动任何参数即可自动完成 `npm run build` 并部署 `dist/`。
- **Netlify**：仓库已内置 `netlify.toml`（已锁定 Node 22 与 SPA 路由回退），导入 GitHub 仓库即可直接构建上线。
