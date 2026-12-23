# 文字星球 (Blogverse)

优雅阅读、轻量创作与多维美学于一体的全栈 / 纯静态双模博客平台。  
基于 **Vite 8 + React 19 + Tailwind CSS v4 + Express / Cloudflare Pages Functions** 构建，开箱支持 **GitHub Pages、Cloudflare Pages、阿里云 ESA Pages / OSS、腾讯云 EdgeOne / COS、Fly.io、ClawCloud (Cloady)、Zeabur 与 VPS Docker**。

---

## 核心特性（最新）

- **10 种结构设计风格**：宣纸墨韵、瑞士包豪斯、赛博霓虹、复古打字机、北欧毛玻璃、极夜纯黑、森林原木、胶片拍立得、华尔街报刊、梦幻极光（覆盖边框、圆角、阴影、材质与排版结构）。
- **9 种语言精细适配**：简体中文、繁體中文、English、हिन्दी（印地语）、العربية（阿拉伯语含 RTL 排版）、Deutsch、Français、한국어、Español。
- **手机 / 电脑一键切换**：手机模式提供触控友好的底部导航；电脑模式提供顶部栏导航、多栏网格与双栏实时分屏编辑器。
- **真实设施状态灯与云端绑定**：页眉实时同步灯 + 设置区数据库/对象存储桶真实连通性探测灯；支持后台热绑定 **Cloudflare D1** 与 **R2 / 腾讯云 COS / 阿里云 OSS / AWS S3**。
- **内置 Pages 打包下载**：应用内「我的」页可一键导出含 `404.html`、`_redirects` 的静态部署压缩包 `blogverse-pages-dist.zip`。

---

## 一、各平台构建参数速查表

| 部署平台 | 配置文件 | Node 版本 | 安装命令 | 构建命令 | 输出目录 | 备注 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **阿里云 ESA Pages** | `esa.jsonc` + `esa-function.js` | `22`（`>=22.12`） | `npm install` | `npm run build` | `./dist` | 已内置边缘入口、完整锁文件与 SPA 回退，请在控制台选 Node 22 |
| **Cloudflare Pages** | `wrangler.jsonc` | `22`（自动） | `pnpm install`（自动） | `npm run build`（兼容 `pnpm build:web`） | `dist` | 自带 `/functions/api/*`，可选绑定 `DB` / `BUCKET` / `KV` |
| **GitHub Pages** | `.github/workflows/pages.yml` | `22`（自动） | `npm install --no-audit --no-fund` | 自动执行 | 自动发布 | 仓库 Settings → Pages → Source 选 **GitHub Actions** |
| **腾讯云 EdgeOne Pages** | — | `20+` / `22` | `npm install` | `npm run build` | `dist` | 也支持直接上传 `blogverse-pages-dist.zip` 解压产物 |
| **Vercel / Netlify** | `vercel.json` / `netlify.toml` | `22`（自动） | 自动 | `npm run build` | `dist` | 导入 GitHub 仓库即可零配置部署 |

---

## 二、关键环境变量说明

### 1. Docker / 容器平台变量

| 变量名 | 是否必须 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `PASSWORD` | **强烈建议设置** | `123456` | 后台管理密码（登录写作、同步、绑定数据库/存储桶）。生产部署务必修改 |
| `PORT` | 可选（平台自动或手动） | `3000` | 容器主监听端口。**标准端口为 `3000`**；生产模式下会自动兼听 `8080` 兜底 |
| `NODE_ENV` | 镜像已内置 | `production` | 镜像内已默认设好，一般无需手动添加 |
| `HOST` | 可选 | 自动双栈 | 默认同时绑定 IPv4 与 IPv6（`::` / `0.0.0.0`），一般无需填写 |
| `DISABLE_FALLBACK_PORT` | 可选 | `false` | 设为 `true` 时关闭 `3000` / `8080` 双端口兼听 |

### 2. 纯静态 Pages 构建变量（可选）

| 变量名 | 默认值 | 适用平台 | 说明 |
| :--- | :--- | :--- | :--- |
| `VITE_PASSWORD` | `123456` | 阿里云 ESA / CF / GitHub Pages 等 | 纯静态无后端模式下前端校验用的管理员密码 |
| `VITE_BASE_URL` | `/` | GitHub Pages 子路径 | GitHub Actions 已自动探测注入（如 `/blogverse/`），根域名部署留空即可 |

### 3. 可选外接数据库与对象存储变量（也可直接在网页「我的」后台图形化绑定）

- **Cloudflare D1 HTTP 数据库**：`CF_ACCOUNT_ID`、`CF_D1_DATABASE_ID`、`CF_API_TOKEN`
- **S3 兼容对象存储（R2 / COS / OSS / MinIO）**：`S3_ENDPOINT`、`S3_BUCKET`、`S3_REGION`（默认 `auto`）、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`S3_PUBLIC_BASE_URL`、`S3_FORCE_PATH_STYLE`（`true`/`false`）

---

## 三、Docker / Fly.io / ClawCloud / 独角鲸云部署指南（重点必看）

### 1. 正确的端口号 & 为什么不会打不开网页？

- **正确容器端口号：`3000`**（Fly.io `fly.toml` 已配置 `internal_port = 3000`，健康检查路径为 `/api/health`）。
- **已彻底修复 Fly.io 等平台打不开网页的问题**：
  1. **双栈监听（IPv4 + IPv6）**：Fly.io 内部代理 `fly-proxy` 会通过容器私有 IPv6 或 IPv4 回环连接应用，现已默认开启双栈监听并在不支持 IPv6 的主机上自动回退 `0.0.0.0`。
  2. **双端口自动兜底（`3000` + `8080`）**：很多平台（例如直接使用 Fly.io 默认模板或 Cloud Run）未指定端口时会默认探测 `8080`；生产容器在监听 `PORT`（默认 `3000`）的同时，会自动兼听 `8080`（若设 `PORT=8080` 则兼听 `3000`），且 `HEALTHCHECK` 自动跟随 `${PORT:-3000}`，彻底告别 502 / Unreachable / 健康检查重启循环。

### 2. 容器大小与内存要求（需要 1GB 内存才能打开网页吗？）

**不需要 1GB 内存！**

本项目 `Dockerfile` 采用两阶段精简构建：运行阶段**不包含 Vite / TypeScript / Tailwind 等构建工具链**，只保留纯净 Node.js + Express 运行时：

| 资源项 | 最低要求 | 推荐配置 | 说明 |
| :--- | :--- | :--- | :--- |
| **运行内存（RAM）** | **256 MB** | **512 MB** | 实测运行时常驻内存约 **50–90 MB**。Fly.io `256mb` 机型即可正常打开网页；推荐 `512mb` 应对多图片上传与同步。**拉取镜像直接运行不需要 1GB 内存** |
| **镜像体积** | ~150 MB | ~150 MB | 支持 `linux/amd64` 与 `linux/arm64` 多架构 |
| **持久化磁盘** | 100 MB | **1 GB** | 挂载至 `/app/.data`，保存文章同步记录、后端绑定配置与本地上传图片 |

> 注意：只有在低配小鸡/VPS 上**直接用源码本地 `docker build` 编译打包**时，前端 Vite 打包才建议至少 1GB 内存（或开启 Swap）；直接拉取 GitHub Actions 构建好的 `ghcr.io` 镜像运行仅需 **256MB–512MB**。

### 3. 一键部署命令

#### A. Fly.io（仓库已内置 `fly.toml`）
```bash
# 方式 1：从仓库源码部署（自动读取 fly.toml 的 3000 端口与 512mb 规格）
fly launch --copy-config --no-deploy
fly secrets set PASSWORD=您的管理密码
fly deploy

# 方式 2：直接拉取 GHCR 镜像部署（记得把 <owner>/<repo> 改为全小写仓库路径）
fly launch --image ghcr.io/<owner>/<repo>:latest --internal-port 3000 --vm-memory 512 --no-deploy
fly secrets set PASSWORD=您的管理密码
fly deploy
```
*(如需要重启不丢本地数据，可执行 `fly volumes create blogverse_data --size 1 --region sin` 后取消 `fly.toml` 中 `[mounts]` 的注释。)*

#### B. 独角鲸云 / 标准 VPS Docker
```bash
docker pull ghcr.io/<owner>/<repo>:latest
docker run -d \
  --name blogverse \
  --restart unless-stopped \
  -p 3000:3000 \
  -e PASSWORD=您的管理密码 \
  -v blogverse_data:/app/.data \
  ghcr.io/<owner>/<repo>:latest
```

#### C. ClawCloud (Cloady) / Zeabur / Sealos 容器平台
- **镜像地址**：`ghcr.io/<owner>/<repo>:latest`（全小写）
- **容器端口**：`3000`
- **环境变量**：`PASSWORD=您的管理密码`
- **挂载目录**：`/app/.data`
- **内存配额**：选择 `256MB` 或 `512MB` 即可正常访问

#### D. Docker Compose（1Panel / Portainer）
```bash
PASSWORD=您的管理密码 docker compose up -d --build
```

---

## 四、阿里云 Pages / Cloudflare Pages / GitHub Pages 部署步骤

### 1. 阿里云 ESA Pages（已修复 Git 拉取构建与 assets/function.js 缺失报错）
仓库根目录已内置 **`esa.jsonc`** 与边缘函数入口 **`esa-function.js`**：
- `entry`: `./esa-function.js`（同时解决 ESA 校验“既没有找到静态网页文件（assets），也没有找到边缘函数入口文件（function js）”报错）
- `installCommand`: `npm install`
- `buildCommand`: `npm run build`（自动生成 `./dist/index.html`、`./dist/404.html`、`./dist/assets/*`）
- `assets.directory`: `./dist`
- `assets.notFoundStrategy`: `singlePageApplication`

**操作步骤**：
1. 将最新代码推送到 GitHub（确保包含 `esa.jsonc`、`esa-function.js`、`vite.config.ts` 和 `package-lock.json`）。
2. 登录 **阿里云控制台 → 边缘安全加速 ESA → Pages → 创建项目 → 关联 Git 仓库**，确认根目录为 `/`（不要选子目录）。
3. 在构建设置中确认 **Node.js 版本选择 `22.x`**（`package.json` 已锁定 `>=22.12.0` 以完全兼容 Vite 8 与 Rolldown，勿选 Node 18 或旧版 20.x），构建命令 `npm run build`、输出目录 `./dist`。
4. 可选环境变量：`VITE_PASSWORD=您的密码`（或 `PASSWORD=您的密码`）。点击部署即可上线。
*(如在 ESA Pages 使用“直接上传”，请上传解压 `blogverse-pages-dist.zip` 后的根目录文件，确保 `index.html` 位于上传目录最顶层。阿里云 OSS 静态托管请开启静态页面，首页填 `index.html`、404 填 `404.html`。)*

### 2. Cloudflare Pages
- **关联 Git 自动构建**：构建命令填 `npm run build`（亦兼容 `pnpm build:web`），输出目录填 `dist`。仓库已同步 `pnpm@10.11.1` 锁文件，解决 `ERR_PNPM_OUTDATED_LOCKFILE`。
- **Functions 绑定（可选）**：部署后可在 **设置 → 函数** 绑定 D1（变量名 `DB`）、R2（变量名 `BUCKET`）、KV（变量名 `KV`）以及环境变量 `PASSWORD`。

### 3. GitHub Pages
- 进入仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。推送代码后会自动构建并部署（自动识别二级子路径并生成 `404.html` 与 `.nojekyll`）。

---

## 五、本地开发与调试

```bash
npm install
npm run dev       # 启动 Express + Vite 全栈开发服务（http://localhost:3000）
npm run build     # 构建生产静态资源至 dist/
npm run start     # 生产模式启动服务
```

更多细节与进阶排障请参阅 [DEPLOYMENT.md](./DEPLOYMENT.md)。
