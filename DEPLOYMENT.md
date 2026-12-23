# BlogVerse 全平台部署与运维指南

本项目已完成全面兼容改造，同时支持 **GitHub Pages**、**Cloudflare Pages（Git 自动拉取 + Functions 全栈 + 直接上传）**、**阿里云 ESA Pages / OSS**、**腾讯云 EdgeOne / COS**、**Fly.io**、**Docker / ClawCloud (Cloady) / Zeabur / 1Panel / 独角鲸云 VPS**，以及 **Vercel / Netlify**。

---

## 一、关键环境变量与构建参数总览

### 1. 容器运行环境变量（Docker / Fly.io / ClawCloud / VPS）

| 变量名 | 必选/可选 | 默认值 | 用途说明 |
| :--- | :--- | :--- | :--- |
| `PASSWORD` | **强烈建议设置** | `123456` | 后台管理密码（写文章、删改、同步及绑定云存储与 D1 数据库使用） |
| `PORT` | 可选 | `3000` | 主 HTTP 服务端口。容器默认暴露 `3000` 与 `8080`，生产模式会自动兼听另一端口兜底 |
| `NODE_ENV` | 镜像内置 | `production` | Docker 镜像已默认设置，本地源码运行 `npm run start` 也会自动设置 |
| `HOST` | 可选 | 自动双栈 | 留空时生产环境自动双栈监听 IPv4 + IPv6；需强制单网卡时可填 `0.0.0.0` |
| `DISABLE_FALLBACK_PORT` | 可选 | `false` | 设为 `true` 可关闭 `3000`/`8080` 双端口兜底兼听 |
| `CF_ACCOUNT_ID` / `CF_D1_DATABASE_ID` / `CF_API_TOKEN` | 可选 | 空 | 通过环境变量直连 Cloudflare D1（也可登录后在网页端热绑定） |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_REGION` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` / `S3_PUBLIC_BASE_URL` / `S3_FORCE_PATH_STYLE` | 可选 | 空 | 通过环境变量直连 S3/R2/COS/OSS 对象存储（也可在网页端热绑定） |

### 2. 静态构建环境变量（Pages 平台）

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `VITE_PASSWORD` | `123456` | 纯静态无后端托管模式下的管理密码 |
| `VITE_BASE_URL` | `/` | GitHub Pages 二级子路径（如 `/blogverse/`），GitHub Actions 已自动探测注入 |

---

## 二、阿里云 Pages (ESA Pages) 与 OSS 部署指南（已修复拉取构建失败）

### 为什么此前在阿里云 ESA Pages 拉取 GitHub 会报错失败？已全面解决：
1. **报错“既没有找到静态网页文件（assets），也没有找到边缘函数入口文件（function js）”**：现已在根目录同时配置 **`esa.jsonc`** 与边缘函数入口 **`esa-function.js`**：
   - `"entry": "./esa-function.js"`（提供合法的 ESA 边缘函数入口，处理 `/api/health`、`/api/status`、`/api/auth`、`/api/sync` 并将静态资源交给 `env.Assets.fetch(request)`）
   - `"installCommand": "npm install"`（使用 Node 原生 `npm` + 同步的 `package-lock.json`，避免缺少 `pnpm`/`bun` 或 `corepack` 报错）
   - `"buildCommand": "npm run build"`（构建时自动输出 `./dist/index.html`、`./dist/404.html`、`./dist/assets/*`）
   - `"assets.directory": "./dist"`
   - `"assets.notFoundStrategy": "singlePageApplication"`（解决 SPA 刷新 404）
2. **Node.js 版本与锁文件一致性（关键）**：Vite 8 / Rolldown / `@vitejs/plugin-react` v6 需要 **Node.js `^20.19.0 || >=22.12.0`**。现已将 `package.json` `engines.node` 调整为 `">=22.12.0"`（与 `.node-version` / `.nvmrc` / `Dockerfile` 保持一致），重新生成包含完整 `resolved` 与 `integrity` 校验信息的 `package-lock.json`，并移除多余的 `bun.lock`，彻底避免 ESA 误选旧版 Node 20.x/18.x 或误识别包管理器导致安装/构建失败。

### 方式 A：阿里云 ESA Pages 关联 GitHub 自动拉取
1. 将最新代码（包含 `esa.jsonc`、`esa-function.js`、`vite.config.ts`、`package-lock.json`、`package.json`）推送到 GitHub。
2. 登录阿里云控制台 → **边缘安全加速 ESA → Pages → 创建项目 → 连接 Git 仓库**，根目录保持 `/`。
3. 确认构建环境 Node 版本为 **22.x**（构建命令 `npm run build` 与输出目录 `./dist` 将由 `esa.jsonc` 自动读取）。
4. 环境变量（可选）：`VITE_PASSWORD=您的密码`（或 `PASSWORD=您的密码`）。点击部署即可上线。

### 方式 B：阿里云 OSS 静态页面上传
1. 在应用内 **「我的 → Pages 静态上传包与部署指南」** 下载 `blogverse-pages-dist.zip` 并解压。
2. 新建「公共读」OSS Bucket → **数据管理 → 静态页面**：默认首页填 `index.html`，默认 404 页填 `404.html`。
3. 上传解压后的全部文件至 Bucket 根目录，或运行 `ossutil cp -r dist/ oss://your-bucket-name/ --update`。

---

## 三、Fly.io 与容器平台 Docker 部署指南（彻底解决部署后打不开网页）

### 1. 为什么 Fly.io 等平台拉取镜像后容易打不开网页？已全部根治：
1. **端口不一致（`8080` vs `3000`）**：Fly.io 默认 `internal_port` 常为 `8080`，而此前容器只监听 `3000`。现已在根目录提供 **`fly.toml`**（明确 `internal_port = 3000`），同时生产服务器在监听 `PORT`（默认 `3000`）时**会自动兼听兜底端口 `8080`**（若设 `PORT=8080` 则兼听 `3000`）。无论平台连接哪个端口都能直接打开网页。
2. **IPv6 与 IPv4 绑定兼容**：Fly.io `fly-proxy` 优先走私有网络 IPv6 / IPv4 桥接。生产服务器默认启用**双栈监听**（并在禁用 IPv6 的主机上自动回退 `0.0.0.0`），不会出现 `not listening on expected address`。
3. **动态端口 `HEALTHCHECK`**：修复此前 Dockerfile 健康检查写死 `3000` 端口导致部分注入 `PORT=8080` 的平台误判不健康重启容器的问题，改为动态读取 `${PORT:-3000}`。

### 2. 容器大小与内存要求（是否需要 1GB 内存才能正常打开网页？）
**不需要 1GB 内存！**
- 现已将 `Dockerfile` 升级为极简两阶段生产镜像：运行层使用 `esbuild` 预编译后的单文件 `server.mjs` + 仅保留 `express` 与 `dotenv` 两个运行时依赖（剔除数百 MB 的 Vite / TS / Tailwind 构建工具链）。
- **成品镜像体积**：约 **150 MB**（`linux/amd64` + `linux/arm64`）。
- **运行时内存占用**：空闲及常规访问约 **50–90 MB**。
  - **最低可运行内存**：**256 MB**（在 Fly.io `256mb`、ClawCloud `256MB` 即可正常打开网页）。
  - **推荐运行内存**：**512 MB**（应对多并发同步、大图上传或内置静态打包更充裕）。
  - **1GB 内存说明**：拉取预构建镜像运行**完全不需要 1GB**；仅在低配 VPS 上直接用源码运行 `docker build` 现编前端时才建议 1GB 内存（或配置 Swap）。

### 3. Fly.io 一键部署
```bash
# 使用仓库自带 fly.toml（已预设 3000 端口、512mb 内存与 /api/health 检查）
fly launch --copy-config --no-deploy
fly secrets set PASSWORD=您的管理密码
fly deploy
```
> 若直接通过 GHCR 镜像创建：
> `fly launch --image ghcr.io/<小写用户名>/<小写仓库名>:latest --internal-port 3000 --vm-memory 512 --no-deploy && fly secrets set PASSWORD=您的管理密码 && fly deploy`

### 4. 独角鲸云 / 标准 VPS / ClawCloud (Cloady) / Zeabur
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
- **ClawCloud (Cloady) / Zeabur / Sealos 参数**：
  - 镜像地址：`ghcr.io/<owner>/<repo>:latest`（全小写）
  - 容器端口：`3000`
  - 环境变量：`PASSWORD=您的管理密码`
  - 持久化路径：`/app/.data`
  - 内存规格：`256MB` 起可用，推荐 `512MB`
- **Docker Compose（1Panel / Portainer）**：
  ```bash
  PASSWORD=您的管理密码 docker compose up -d --build
  ```

---

## 四、Cloudflare Pages 部署指南（已修复锁文件报错）

1. 已使用与 CF 构建机一致的 `pnpm@10.11.1` 生成完全匹配 `package.json` 的 `pnpm-lock.yaml` 与 `package-lock.json`，并配置 `.npmrc` 兜底，彻底解决 `ERR_PNPM_OUTDATED_LOCKFILE`。
2. 关联 GitHub 参数：
   - **构建命令**：`npm run build`（兼容 `pnpm build` / `pnpm build:web`）
   - **输出目录**：`dist`
   - **环境变量（可选）**：`PASSWORD=您的管理密码`
   - **函数绑定（可选）**：D1 变量名 `DB`、R2 变量名 `BUCKET`、KV 变量名 `KV`
3. 也支持直接在 CF Dashboard 选择 **上传资产 (Upload assets)** 拖入应用内导出的 `blogverse-pages-dist.zip`。

---

## 五、GitHub Pages / 腾讯云 / Vercel / Netlify

- **GitHub Pages**：在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**，`.github/workflows/pages.yml` 会自动探测子路径（如 `/<repo>/` 或根域名 `/`）并生成 `404.html` 与 `.nojekyll`。
- **腾讯云 EdgeOne Pages / COS**：EdgeOne 关联仓库填 `npm run build`、输出目录 `dist`、Node `22`；COS 静态网站设置首页 `index.html` 与错误页 `404.html`，上传解压产物即可。
- **Vercel / Netlify**：仓库已内置 `vercel.json` 与 `netlify.toml`，导入仓库后直接一键构建部署。
