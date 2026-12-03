# 文字星球 (Blogverse) - 全场景现代博客与创作平台

一款以优雅阅读、轻量创作与多维结构美学为核心的全栈/静态双模博客系统（Vite + React 19 + Tailwind CSS v4 + Express / Cloudflare Pages Functions）。

## 核心特性

1. **10 种结构设计风格**：宣纸墨韵、瑞士包豪斯、赛博霓虹、复古打字机、北欧毛玻璃、极夜纯黑、森林原木、胶片拍立得、华尔街报刊、梦幻极光（差异化边框、圆角、阴影、毛玻璃与字体结构）。
2. **9 种语言精细适配**：简体中文、繁體中文、English、हिन्दी（印地语）、العربية（阿拉伯语含 RTL 排版）、Deutsch、Français、한국어、Español。
3. **手机 / 电脑一键切换**：手机模式提供触控友好的底部导航与大触控区；电脑模式提供顶部栏导航、多栏网格与双栏实时分屏编辑器。
4. **真实基础设施状态灯与对象存储绑定**：设置区提供数据库与对象存储桶真实探测状态灯、页眉提供同步状态指示灯，支持后台绑定 Cloudflare R2 / 腾讯云 COS / 阿里云 OSS / AWS S3 与 Cloudflare D1。
5. **全平台即刻部署**：
   - **GitHub Pages**：推送即自动部署，自动适配子路径与 `404.html` 路由。
   - **Cloudflare Pages**：支持 Git 自动拉取构建（内置 `/functions/api/*` 与 D1/R2/KV 绑定）及 ZIP 上传部署。
   - **腾讯云 / 阿里云 / Vercel / Netlify**：支持应用内一键下载 `blogverse-pages-dist.zip` 上传部署。
   - **Docker / ClawCloud (Cloady) / 独角鲸云 VPS**：内置多架构 `Dockerfile`、`docker-compose.yml` 与 GitHub Actions 自动镜像构建。

## 本地开发与构建

```bash
npm install
npm run dev       # 启动 Express + Vite 全栈服务（端口 3000）
npm run build     # 构建生产静态产物至 dist/
npm run start     # 生产模式启动服务
```

详细多平台上线指南请参阅 [DEPLOYMENT.md](./DEPLOYMENT.md)。
