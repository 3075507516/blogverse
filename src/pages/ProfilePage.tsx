import {
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CloudCheck,
  CloudUpload,
  Copy,
  Database,
  Download,
  Edit3,
  FileArchive,
  Globe,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Info,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Type,
  UserCircle,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Avatar, BrandMark } from "@/components/BlogUI";
import { type DatabaseProviderId, useBlogStore } from "@/lib/blog-store";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "@/lib/i18n";
import { pickLocalImages } from "@/lib/image-picker";
import { getContrastText, THEME_STYLES, TIMEZONES } from "@/lib/theme-presets";

type StorageProviderPreset = {
  id: string;
  label: string;
  freeTier: string;
  endpointHint: string;
  regionHint: string;
  forcePathStyle: boolean;
  guide: string;
};

const STORAGE_PRESETS: StorageProviderPreset[] = [
  {
    id: "r2",
    label: "Cloudflare R2",
    freeTier: "10GB/月免费存储 · 零出口流量费",
    endpointHint: "https://<account_id>.r2.cloudflarestorage.com",
    regionHint: "auto",
    forcePathStyle: true,
    guide: "在 Cloudflare 控制台 → R2 → 管理 R2 API 令牌创建 S3 凭证；Endpoint 填入账户专属 S3 域名，Region 填 auto，建议开启 Path-Style；Public CDN 可填绑定的 r2.dev 或自定义域名。",
  },
  {
    id: "supabase-s3",
    label: "Supabase Storage",
    freeTier: "1GB 免费存储 · 原生 S3 兼容协议",
    endpointHint: "https://<project_ref>.supabase.co/storage/v1/s3",
    regionHint: "ap-southeast-1",
    forcePathStyle: true,
    guide: "在 Supabase → Project Settings → Storage → S3 Access Keys 生成 Key；Endpoint 末尾带 /storage/v1/s3，Region 填项目所在区域（如 ap-southeast-1），开启 Path-Style。",
  },
  {
    id: "b2",
    label: "Backblaze B2",
    freeTier: "10GB 免费存储 · 每日 1GB 免费下行",
    endpointHint: "https://s3.us-west-004.backblazeb2.com",
    regionHint: "us-west-004",
    forcePathStyle: true,
    guide: "在 Backblaze 控制台新建 Bucket 后进入 App Keys 创建 Key（keyID 即 Access Key ID，applicationKey 即 Secret Key），Endpoint 从 Bucket 详情页复制 S3 Endpoint。",
  },
  {
    id: "qiniu",
    label: "七牛云 Kodo",
    freeTier: "实名认证享 10GB 免费标准存储",
    endpointHint: "https://s3-cn-east-1.qiniucs.com",
    regionHint: "cn-east-1",
    forcePathStyle: false,
    guide: "在七牛云密钥管理获取 AK/SK，Endpoint 使用对应区域的 S3 兼容域名（如华东 s3-cn-east-1.qiniucs.com、华南 s3-cn-south-1.qiniucs.com），Public CDN 填绑定的外链域名。",
  },
  {
    id: "cos",
    label: "腾讯云 COS",
    freeTier: "新用户免费额度 · 国内高速 CDN",
    endpointHint: "https://cos.ap-shanghai.myqcloud.com",
    regionHint: "ap-shanghai",
    forcePathStyle: false,
    guide: "在腾讯云访问管理 CAM 获取 SecretId / SecretKey，Bucket 名称需带 APPID 后缀（如 blog-1250000000），Region 填如 ap-shanghai，关闭 Path-Style。",
  },
  {
    id: "oss",
    label: "阿里云 OSS",
    freeTier: "按量极低成本 · 支持公共读",
    endpointHint: "https://oss-cn-hangzhou.aliyuncs.com",
    regionHint: "cn-hangzhou",
    forcePathStyle: false,
    guide: "在阿里云 RAM 控制台创建具备 OSS 权限的 AccessKey，Endpoint 填外网域名（如 https://oss-cn-hangzhou.aliyuncs.com），Region 填 cn-hangzhou，关闭 Path-Style。",
  },
  {
    id: "s3",
    label: "AWS S3 / MinIO",
    freeTier: "AWS 12个月免费层 / 自建 MinIO 零成本",
    endpointHint: "https://s3.us-east-1.amazonaws.com",
    regionHint: "us-east-1",
    forcePathStyle: true,
    guide: "兼容任意自建 MinIO / RustFS / Garage 或 AWS S3。自建 MinIO 请填入 API 端口地址并开启 Force Path-Style。",
  },
];

type DatabasePreset = {
  id: DatabaseProviderId;
  label: string;
  freeTier: string;
  guide: string;
};

const DATABASE_PRESETS: DatabasePreset[] = [
  {
    id: "supabase",
    label: "Supabase",
    freeTier: "免费 500MB PostgreSQL + PostgREST HTTPS",
    guide: "在 Supabase → Project Settings → API 复制 Project URL（https://xxx.supabase.co）与 service_role（或 anon）Key。首次使用需在 Supabase SQL Editor 运行一次下方建表 SQL。",
  },
  {
    id: "neon",
    label: "Neon",
    freeTier: "免费 0.5GB Serverless Postgres · 支持 HTTP SQL",
    guide: "在 Neon Console → Dashboard → Connection Details 复制完整连接串（postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require），保存时自动探测并建表。",
  },
  {
    id: "planetscale",
    label: "PlanetScale",
    freeTier: "Vitess Serverless MySQL · HTTP Fetch RPC",
    guide: "在 PlanetScale 控制台 → Branch → Connect 选择 @planetscale/database（或 General），获取 Host（如 aws.connect.psdb.cloud）、Username 与 Password，保存自动建表。",
  },
  {
    id: "tidb",
    label: "TiDB Serverless",
    freeTier: "免费 5GB MySQL 兼容分布式库 · HTTP SQL API",
    guide: "在 TiDB Cloud Serverless 控制台开启 HTTP Endpoint 并创建密码，填入 Gateway Host（如 gateway01.us-west-2.prod.aws.tidbcloud.com）、用户名、密码与数据库名（默认 test）。",
  },
  {
    id: "turso",
    label: "Turso",
    freeTier: "免费 9GB 存储 · 500 个边缘 SQLite 库",
    guide: "在 Turso Dashboard 或 CLI 运行 turso db show --url 与 turso db tokens create 获取 libsql:// URL 与 Auth Token，保存后通过 Hrana HTTP 自动探测并建表。",
  },
  {
    id: "d1",
    label: "Cloudflare D1",
    freeTier: "免费 5GB SQLite · 每日 500 万次读取",
    guide: "在 Cloudflare Dashboard 右侧栏复制 Account ID，进入 Workers & Pages → D1 复制 Database ID，并在个人资料 → API 令牌创建带 D1 Edit 权限的 Token，保存自动建表。",
  },
];

const SUPABASE_INIT_SQL = `CREATE TABLE IF NOT EXISTS blogverse_articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  data_json TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS blogverse_config (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);`;

export function ProfilePage() {
  const {
    savedIds,
    readIds,
    likedIds,
    isAdmin,
    adminLogin,
    adminLogout,
    changeAdminPassword,
    siteName,
    adminName,
    displayAuthorName,
    setAdminName,
    syncStatus,
    syncMessage,
    syncWithCloud,
    setSiteName,
    userAvatar,
    setUserAvatar,
    customBackground,
    setCustomBackground,
    uploadImageAsset,
    theme,
    setThemeId,
    language,
    setLanguage,
    layoutMode,
    t,
    timezone,
    setTimezone,
    currentTimeString,
    currentDateString,
    infraStatus,
    refreshInfraStatus,
    bindObjectStorage,
    unbindObjectStorage,
    bindDatabase,
    unbindDatabase,
  } = useBlogStore();

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showSiteNameModal, setShowSiteNameModal] = useState(false);
  const [showAdminNameModal, setShowAdminNameModal] = useState(false);
  const [showPagesGuideModal, setShowPagesGuideModal] = useState(false);
  const [guideTab, setGuideTab] = useState<"github" | "cf" | "tencent" | "aliyun" | "docker">("github");

  // Collapsible external DB & Bucket section state (open/collapse)
  const [isInfraExpanded, setIsInfraExpanded] = useState(true);
  const [showInfraGuideTable, setShowInfraGuideTable] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const [inputPassword, setInputPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");

  const [newSiteName, setNewSiteName] = useState(siteName);
  const [newAdminName, setNewAdminName] = useState(displayAuthorName);
  const [updateExistingAuthor, setUpdateExistingAuthor] = useState(true);

  // Object Storage Binding form state
  const [s3Provider, setS3Provider] = useState("Cloudflare R2");
  const [s3Endpoint, setS3Endpoint] = useState(infraStatus.bucket.endpoint || "");
  const [s3Bucket, setS3Bucket] = useState(infraStatus.bucket.bucketName || "");
  const [s3Region, setS3Region] = useState("auto");
  const [s3AccessKeyId, setS3AccessKeyId] = useState("");
  const [s3SecretKey, setS3SecretKey] = useState("");
  const [s3PublicBaseUrl, setS3PublicBaseUrl] = useState(infraStatus.bucket.publicBaseUrl || "");
  const [s3ForcePathStyle, setS3ForcePathStyle] = useState(true);
  const [bucketTestMsg, setBucketTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bucketBusy, setBucketBusy] = useState(false);

  // Multi-Provider External Database Binding form state
  const [dbProvider, setDbProvider] = useState<DatabaseProviderId>("supabase");
  const [d1AccountId, setD1AccountId] = useState("");
  const [d1DatabaseId, setD1DatabaseId] = useState("");
  const [d1ApiToken, setD1ApiToken] = useState("");
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [supabaseKey, setSupabaseKey] = useState("");
  const [neonConnectionString, setNeonConnectionString] = useState("");
  const [tursoUrl, setTursoUrl] = useState("");
  const [tursoToken, setTursoToken] = useState("");
  const [sqlHost, setSqlHost] = useState("");
  const [sqlUsername, setSqlUsername] = useState("");
  const [sqlPassword, setSqlPassword] = useState("");
  const [sqlDatabase, setSqlDatabase] = useState("test");
  const [dbTestMsg, setDbTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dbBusy, setDbBusy] = useState(false);

  // Pages ZIP download state
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipMsg, setZipMsg] = useState("");

  // Hydrate empty S3 form fields once backend infraStatus resolves
  useEffect(() => {
    if (infraStatus.bucket.endpoint && !s3Endpoint) {
      setS3Endpoint(infraStatus.bucket.endpoint);
    }
    if (infraStatus.bucket.bucketName && !s3Bucket) {
      setS3Bucket(infraStatus.bucket.bucketName);
    }
    if (infraStatus.bucket.publicBaseUrl && !s3PublicBaseUrl) {
      setS3PublicBaseUrl(infraStatus.bucket.publicBaseUrl);
    }
  }, [
    infraStatus.bucket.bucketName,
    infraStatus.bucket.endpoint,
    infraStatus.bucket.publicBaseUrl,
    s3Bucket,
    s3Endpoint,
    s3PublicBaseUrl,
  ]);

  const primaryContrast = getContrastText(theme.primary);
  const isDesktop = layoutMode === "desktop";

  const stats = [
    { value: "12", label: t("statStreak") },
    { value: String(readIds.length + 16), label: t("statRead") },
    { value: String(savedIds.length), label: t("statSaved") },
  ];

  const handleLogin = async () => {
    if (loginBusy) return;
    setLoginError("");
    setLoginBusy(true);
    try {
      const success = await adminLogin(inputPassword);
      if (success) {
        setShowLoginModal(false);
        setInputPassword("");
      } else {
        setLoginError(t("loginWrongPwd"));
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordMsg("");
    if (!newPassword.trim()) {
      setPasswordMsg(t("pwdEmptyMsg"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg(t("pwdMismatchMsg"));
      return;
    }
    const res = await changeAdminPassword(newPassword.trim());
    setPasswordMsg(res.ok ? "OK" : res.message);
    if (res.ok) {
      setTimeout(() => {
        setShowPasswordModal(false);
        setNewPassword("");
        setConfirmPassword("");
        setPasswordMsg("");
      }, 800);
    }
  };

  const handlePickAvatar = async () => {
    const images = await pickLocalImages(false);
    if (images.length > 0) {
      const resolved = await uploadImageAsset(images[0]);
      setUserAvatar(resolved);
    }
  };

  const handlePickBackground = async () => {
    const images = await pickLocalImages(false);
    if (images.length > 0) {
      const resolved = await uploadImageAsset(images[0]);
      setCustomBackground(resolved);
    }
  };

  const handleDownloadPagesZip = async () => {
    setDownloadingZip(true);
    setZipMsg("");
    try {
      const res = await fetch("/api/pages/bundle");
      const ctype = res.headers.get("content-type") || "";
      if (!res.ok || !ctype.includes("application/zip")) {
        throw new Error("Static host active: download blogverse-pages-dist from GitHub Actions Artifacts or run npm run build");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "blogverse-pages-dist.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setZipMsg("blogverse-pages-dist.zip");
    } catch (err: unknown) {
      setZipMsg(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleSaveBucket = async () => {
    setBucketBusy(true);
    setBucketTestMsg(null);
    const res = await bindObjectStorage({
      provider: s3Provider,
      endpoint: s3Endpoint,
      bucket: s3Bucket,
      region: s3Region,
      accessKeyId: s3AccessKeyId,
      secretAccessKey: s3SecretKey,
      publicBaseUrl: s3PublicBaseUrl,
      forcePathStyle: s3ForcePathStyle,
    });
    setBucketTestMsg({ ok: res.ok, text: res.message });
    setBucketBusy(false);
  };

  const handleUnbindBucket = async () => {
    setBucketBusy(true);
    const res = await unbindObjectStorage();
    setBucketTestMsg({ ok: res.ok, text: res.message });
    setBucketBusy(false);
  };

  const handleSaveDatabase = async () => {
    setDbBusy(true);
    setDbTestMsg(null);
    const res = await bindDatabase({
      provider: dbProvider,
      accountId: d1AccountId,
      databaseId: d1DatabaseId,
      apiToken: d1ApiToken,
      supabaseUrl,
      supabaseKey,
      connectionString: neonConnectionString,
      tursoUrl,
      tursoToken,
      host: sqlHost,
      username: sqlUsername,
      password: sqlPassword,
      database: sqlDatabase,
    });
    setDbTestMsg({ ok: res.ok, text: res.message });
    setDbBusy(false);
  };

  const handleUnbindDatabase = async () => {
    setDbBusy(true);
    const res = await unbindDatabase();
    setDbTestMsg({ ok: res.ok, text: res.message });
    setDbBusy(false);
  };

  const handleCopySupabaseSql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_INIT_SQL);
      setSqlCopied(true);
      setTimeout(() => setSqlCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const activeDbPreset = DATABASE_PRESETS.find((d) => d.id === dbProvider) || DATABASE_PRESETS[0];
  const activeStoragePreset = STORAGE_PRESETS.find((s) => s.label === s3Provider) || STORAGE_PRESETS[0];

  const dbLightColor = infraStatus.database.connected
    ? "#10B981"
    : infraStatus.database.configured
      ? "#F43F5E"
      : "#F59E0B";

  const dbLightLabel = infraStatus.database.connected
    ? t("dbConnected")
    : infraStatus.database.configured
      ? t("dbError")
      : t("dbUnbound");

  const bucketLightColor = infraStatus.bucket.connected
    ? "#10B981"
    : infraStatus.bucket.configured
      ? "#F43F5E"
      : "#F59E0B";

  const bucketLightLabel = infraStatus.bucket.connected
    ? t("bucketConnected")
    : infraStatus.bucket.configured
      ? t("bucketError")
      : t("bucketUnbound");

  return (
    <div className="px-4 sm:px-5 pt-4 pb-10">
      {/* Top Meta Row */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black tracking-[1.1px]" style={{ color: theme.subText }}>
          {t("profileEyebrow")} · {siteName}
        </span>
        <BrandMark compact />
      </div>

      {/* Top Grid: Profile Card + Clock Card (2 columns on Desktop) */}
      <div className={isDesktop ? "grid grid-cols-1 md:grid-cols-2 gap-4 mt-4" : "flex flex-col gap-4 mt-4"}>
        {/* Live Network Time Clock */}
        <section
          className="p-4 flex flex-col justify-center"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
            borderWidth: theme.borderWidth,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius,
            boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
            backdropFilter: theme.backdropBlur ? "blur(12px)" : undefined,
          }}
        >
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <span
                className="w-[7px] h-[7px] rounded-full animate-pulse"
                style={{ backgroundColor: theme.accent }}
              />
              <span className="text-[11px] font-extrabold" style={{ color: theme.accent }}>
                {t("timezoneClockTitle")}
              </span>
            </div>
            <span className="text-[11px] font-semibold" style={{ color: theme.subText }}>
              {timezone}
            </span>
          </div>
          <div
            className="text-[30px] sm:text-[32px] font-black tracking-wider tabular-nums"
            style={{ color: theme.text }}
          >
            {currentTimeString}
          </div>
          <div className="text-[12px] mt-1 font-semibold" style={{ color: theme.subText }}>
            {currentDateString}
          </div>
        </section>

        {/* Profile Card with VISIBLE Login / Logout Text Button */}
        <section
          className="p-4 flex items-center justify-between gap-3"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.border,
            borderWidth: theme.borderWidth,
            borderStyle: theme.borderStyle || "solid",
            borderRadius: theme.borderRadius,
            boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
            backdropFilter: theme.backdropBlur ? "blur(12px)" : undefined,
          }}
        >
          <div className="flex items-center min-w-0 flex-1">
            <button
              type="button"
              onClick={() => void handlePickAvatar()}
              aria-label={t("avatarLabel")}
              className="relative cursor-pointer shrink-0"
            >
              {userAvatar ? (
                <img
                  src={userAvatar}
                  alt={t("avatarLabel")}
                  className="w-14 h-14 rounded-full object-cover"
                />
              ) : (
                <Avatar name={displayAuthorName.slice(0, 1)} tone={theme.accentSoft} size={56} />
              )}
              <span
                className="absolute -bottom-0.5 -end-0.5 w-[20px] h-[20px] rounded-full flex items-center justify-center border-2 border-white"
                style={{ backgroundColor: theme.primary, color: primaryContrast }}
              >
                <Camera size={11} />
              </span>
            </button>

            <div className="flex-1 ms-3 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[20px] font-black tracking-tight truncate" style={{ color: theme.text }}>
                  {displayAuthorName}
                </h2>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNewAdminName(adminName || displayAuthorName);
                      setUpdateExistingAuthor(true);
                      setShowAdminNameModal(true);
                    }}
                    aria-label={t("changeAdminNameTitle")}
                    className="p-1 rounded-md cursor-pointer transition-opacity hover:opacity-75"
                    style={{ color: theme.accent }}
                  >
                    <Edit3 size={14} />
                  </button>
                ) : null}
                {isAdmin ? (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                    style={{
                      backgroundColor: theme.accent,
                      color: getContrastText(theme.accent),
                    }}
                  >
                    <ShieldCheck size={11} />
                    {t("adminBadge")}
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
                    style={{
                      backgroundColor: theme.accentSoft,
                      color: theme.subText,
                    }}
                  >
                    {t("visitorBadge")}
                  </span>
                )}
              </div>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold mt-1.5"
                style={{ backgroundColor: theme.accentSoft, color: theme.accent }}
              >
                <Sparkles size={11} />
                {isAdmin ? t("adminActivePill") : t("readerPill")}
              </span>
            </div>
          </div>

          {/* Explicit text button for Logout or Login */}
          {isAdmin ? (
            <button
              type="button"
              onClick={adminLogout}
              className="flex items-center gap-1.5 px-3.5 py-2.5 text-[12px] font-extrabold bg-[#FFF0F0] border border-[#FFD6D6] text-[#D94A3F] cursor-pointer transition-transform active:scale-95 shrink-0"
              style={{ borderRadius: theme.borderRadius === 0 ? 0 : 12 }}
            >
              <LogOut size={16} />
              <span>{t("logoutLabel")}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2.5 text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95 shrink-0"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <KeyRound size={15} />
              <span>{t("confirmLogin")}</span>
            </button>
          )}
        </section>
      </div>

      {/* Stats */}
      <section
        className="flex mt-4 py-3.5"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
          boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        }}
      >
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className="flex-1 flex flex-col items-center"
            style={{
              borderInlineEnd: index < stats.length - 1 ? `1px solid ${theme.border}` : "none",
            }}
          >
            <span className="text-[19px] font-black" style={{ color: theme.text }}>
              {stat.value}
            </span>
            <span className="text-[10.5px] font-bold mt-1" style={{ color: theme.subText }}>
              {stat.label}
            </span>
          </div>
        ))}
      </section>

      {/* COLLAPSIBLE EXTERNAL DATABASE & OBJECT STORAGE BUCKET SECTION */}
      <section
        className="mt-7 overflow-hidden"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
          boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        }}
      >
        {/* Always-visible Header with Real Live Status Lights + Expand/Collapse Button */}
        <div className="p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsInfraExpanded((prev) => !prev)}
              className="flex items-center gap-2 text-start cursor-pointer min-w-0 flex-1"
            >
              <div
                className="w-8 h-8 flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: theme.accentSoft,
                  borderRadius: theme.borderRadius === 0 ? 0 : 10,
                }}
              >
                <Database size={16} style={{ color: theme.accent }} />
              </div>
              <div className="min-w-0">
                <h3 className="text-[16px] font-black truncate" style={{ color: theme.text }}>
                  {t("infraSectionTitle")}
                </h3>
                <p className="text-[11px] truncate" style={{ color: theme.subText }}>
                  {t("infraSectionDesc")}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void refreshInfraStatus()}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderStyle: theme.borderStyle || "solid",
                  borderRadius: theme.borderRadius === 0 ? 0 : 9,
                  color: theme.text,
                }}
              >
                <RefreshCw size={12} className={infraStatus.loading ? "animate-spin" : ""} />
                <span>{t("refreshStatusBtn")}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsInfraExpanded((prev) => !prev)}
                aria-expanded={isInfraExpanded}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: theme.accentSoft,
                  color: theme.accent,
                  borderRadius: theme.borderRadius === 0 ? 0 : 9,
                }}
              >
                <span>{isInfraExpanded ? t("infraCollapseBtn") : t("infraExpandBtn")}</span>
                {isInfraExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {/* Dual Live Status Lights Summary Bar (Visible even when collapsed!) */}
          <div className={isDesktop ? "grid grid-cols-1 md:grid-cols-2 gap-2.5" : "flex flex-col gap-2"}>
            {/* Real Database LED */}
            <div
              className="px-3 py-2.5 flex items-center justify-between gap-2"
              style={{
                backgroundColor: theme.background,
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Database size={15} style={{ color: theme.accent }} className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold truncate" style={{ color: theme.text }}>
                    {t("dbLightTitle")} · {infraStatus.database.provider}
                  </div>
                  <div className="text-[10.5px] truncate" style={{ color: theme.subText }}>
                    {infraStatus.database.label}
                  </div>
                </div>
              </div>
              <div
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-extrabold shrink-0"
                style={{
                  backgroundColor: `${dbLightColor}18`,
                  color: dbLightColor,
                  borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: dbLightColor,
                    boxShadow: `0 0 8px ${dbLightColor}`,
                  }}
                />
                <span>
                  {dbLightLabel}
                  {infraStatus.database.connected && infraStatus.database.latencyMs !== undefined
                    ? ` · ${infraStatus.database.latencyMs}ms`
                    : ""}
                </span>
              </div>
            </div>

            {/* Real Object Storage Bucket LED */}
            <div
              className="px-3 py-2.5 flex items-center justify-between gap-2"
              style={{
                backgroundColor: theme.background,
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: theme.borderRadius === 0 ? 0 : 12,
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive size={15} style={{ color: theme.accent }} className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12px] font-extrabold truncate" style={{ color: theme.text }}>
                    {t("bucketLightTitle")} · {infraStatus.bucket.provider}
                    {infraStatus.bucket.bucketName ? ` (${infraStatus.bucket.bucketName})` : ""}
                  </div>
                  <div className="text-[10.5px] truncate" style={{ color: theme.subText }}>
                    {infraStatus.bucket.label}
                  </div>
                </div>
              </div>
              <div
                className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-extrabold shrink-0"
                style={{
                  backgroundColor: `${bucketLightColor}18`,
                  color: bucketLightColor,
                  borderRadius: theme.badgeStyle === "square" ? theme.tagRadius : 999,
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: bucketLightColor,
                    boxShadow: `0 0 8px ${bucketLightColor}`,
                  }}
                />
                <span>
                  {bucketLightLabel}
                  {infraStatus.bucket.connected && infraStatus.bucket.latencyMs !== undefined
                    ? ` · ${infraStatus.bucket.latencyMs}ms`
                    : ""}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Content Area */}
        {isInfraExpanded ? (
          <div className="px-4 pb-4 pt-1 border-t space-y-4" style={{ borderColor: theme.border }}>
            {/* Quick Reference Toggle for All 6 Free DBs & All Free Buckets */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold" style={{ color: theme.subText }}>
                支持：Supabase / Neon / PlanetScale / TiDB Serverless / Turso / Cloudflare D1 及多种免费对象存储桶
              </span>
              <button
                type="button"
                onClick={() => setShowInfraGuideTable((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
                style={{
                  backgroundColor: theme.accentSoft,
                  color: theme.accent,
                  borderRadius: 8,
                }}
              >
                <Info size={12} />
                <span>{showInfraGuideTable ? "收起免费方案总览" : "查看全部数据库与存储桶说明"}</span>
              </button>
            </div>

            {showInfraGuideTable ? (
              <div
                className="p-3 rounded-xl space-y-3 text-[11.5px] leading-[18px]"
                style={{ backgroundColor: theme.background, color: theme.text }}
              >
                <div>
                  <div className="font-black mb-1.5" style={{ color: theme.accent }}>
                    一、6 大免费云数据库接入说明（均采用 HTTPS 直连，无需额外驱动）
                  </div>
                  <div className={isDesktop ? "grid grid-cols-2 gap-2" : "space-y-2"}>
                    {DATABASE_PRESETS.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-lg border"
                        style={{ borderColor: theme.border, backgroundColor: theme.cardBg }}
                      >
                        <div className="font-extrabold flex items-center justify-between gap-2">
                          <span>{item.label}</span>
                          <span className="text-[10px] opacity-80" style={{ color: theme.accent }}>
                            {item.freeTier}
                          </span>
                        </div>
                        <p className="text-[11px] mt-1 opacity-85" style={{ color: theme.subText }}>
                          {item.guide}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="font-black mb-1.5" style={{ color: theme.accent }}>
                    二、免费对象存储桶接入说明（标准 S3 SigV4 协议直连）
                  </div>
                  <div className={isDesktop ? "grid grid-cols-2 gap-2" : "space-y-2"}>
                    {STORAGE_PRESETS.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-lg border"
                        style={{ borderColor: theme.border, backgroundColor: theme.cardBg }}
                      >
                        <div className="font-extrabold flex items-center justify-between gap-2">
                          <span>{item.label}</span>
                          <span className="text-[10px] opacity-80" style={{ color: theme.accent }}>
                            {item.freeTier}
                          </span>
                        </div>
                        <p className="text-[11px] mt-1 opacity-85" style={{ color: theme.subText }}>
                          {item.guide}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Logged-in Inline 1-Click Forms vs Visitor Lock Notice */}
            {!isAdmin ? (
              <div
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border"
                style={{
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                }}
              >
                <div className="flex items-start gap-2.5">
                  <Lock size={17} style={{ color: theme.accent }} className="mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[13px] font-extrabold" style={{ color: theme.text }}>
                      {t("infraLoginUnlockBtn")}
                    </div>
                    <p className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                      {t("infraLoginUnlockDesc")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(true)}
                  className="px-4 py-2 text-[12px] font-extrabold cursor-pointer shrink-0 transition-transform active:scale-95"
                  style={{
                    backgroundColor: theme.primary,
                    color: primaryContrast,
                    borderRadius: theme.borderRadius === 0 ? 0 : 10,
                  }}
                >
                  {t("confirmLogin")}
                </button>
              </div>
            ) : (
              <div className={isDesktop ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "flex flex-col gap-4"}>
                {/* FORM 1: External Cloud Database Form */}
                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                  }}
                >
                  <div className="space-y-3">
                    <div>
                      <h4 className="text-[14px] font-black" style={{ color: theme.text }}>
                        {t("dbModalTitle")}
                      </h4>
                      <p className="text-[11px] mt-0.5" style={{ color: theme.subText }}>
                        {t("dbModalDesc")}
                      </p>
                    </div>

                    {/* 6 Database Providers Selector */}
                    <div className="flex flex-wrap gap-1.5">
                      {DATABASE_PRESETS.map((preset) => {
                        const selected = dbProvider === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setDbProvider(preset.id);
                              setDbTestMsg(null);
                            }}
                            className="px-2.5 py-1 text-[11px] font-extrabold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: selected ? theme.primary : theme.accentSoft,
                              color: selected ? primaryContrast : theme.accent,
                              borderRadius: 8,
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Database Provider Guide */}
                    <div
                      className="p-2.5 rounded-lg text-[11px] leading-[17px] border"
                      style={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.border,
                        color: theme.subText,
                      }}
                    >
                      <div className="font-extrabold mb-0.5" style={{ color: theme.text }}>
                        {activeDbPreset.label} · {activeDbPreset.freeTier}
                      </div>
                      <p>{activeDbPreset.guide}</p>

                      {dbProvider === "supabase" ? (
                        <div className="mt-2">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10.5px] font-bold" style={{ color: theme.accent }}>
                              Supabase 首次建表 SQL（在 SQL Editor 执行一次）：
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopySupabaseSql()}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-extrabold cursor-pointer"
                              style={{
                                backgroundColor: theme.accentSoft,
                                color: theme.accent,
                                borderRadius: 6,
                              }}
                            >
                              <Copy size={10} />
                              <span>{sqlCopied ? "已复制" : "一键复制 SQL"}</span>
                            </button>
                          </div>
                          <pre className="p-2 rounded bg-black/85 text-emerald-300 text-[10px] overflow-x-auto leading-[14px]">
                            {SUPABASE_INIT_SQL}
                          </pre>
                        </div>
                      ) : null}
                    </div>

                    {/* Dynamic Form Inputs per Selected Database */}
                    <div className="space-y-2.5">
                      {dbProvider === "supabase" ? (
                        <>
                          <InputField
                            label="Supabase Project URL"
                            value={supabaseUrl}
                            onChange={setSupabaseUrl}
                            placeholder="https://xxxxxxxxxxxx.supabase.co"
                            theme={theme}
                          />
                          <InputField
                            label="API Key (推荐 service_role key 或配置好 RLS 的 anon key)"
                            value={supabaseKey}
                            onChange={setSupabaseKey}
                            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                            type="password"
                            theme={theme}
                          />
                        </>
                      ) : dbProvider === "neon" ? (
                        <InputField
                          label="Neon PostgreSQL Connection String"
                          value={neonConnectionString}
                          onChange={setNeonConnectionString}
                          placeholder="postgresql://user:password@ep-xxx.aws.neon.tech/neondb?sslmode=require"
                          type="password"
                          theme={theme}
                        />
                      ) : dbProvider === "turso" ? (
                        <>
                          <InputField
                            label="Turso Database URL"
                            value={tursoUrl}
                            onChange={setTursoUrl}
                            placeholder="libsql://blogverse-yourname.turso.io"
                            theme={theme}
                          />
                          <InputField
                            label="Turso Auth Token"
                            value={tursoToken}
                            onChange={setTursoToken}
                            placeholder="eyJhbGciOiJFZERTQSIsInR5cCI6..."
                            type="password"
                            theme={theme}
                          />
                        </>
                      ) : dbProvider === "tidb" ? (
                        <>
                          <InputField
                            label="TiDB Serverless Gateway Host"
                            value={sqlHost}
                            onChange={setSqlHost}
                            placeholder="gateway01.us-west-2.prod.aws.tidbcloud.com"
                            theme={theme}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <InputField
                              label="Username"
                              value={sqlUsername}
                              onChange={setSqlUsername}
                              placeholder="xxxxxxxx.root"
                              theme={theme}
                            />
                            <InputField
                              label="Database Name"
                              value={sqlDatabase}
                              onChange={setSqlDatabase}
                              placeholder="test"
                              theme={theme}
                            />
                          </div>
                          <InputField
                            label="Password"
                            value={sqlPassword}
                            onChange={setSqlPassword}
                            placeholder="TiDB Serverless Password"
                            type="password"
                            theme={theme}
                          />
                        </>
                      ) : dbProvider === "planetscale" ? (
                        <>
                          <InputField
                            label="PlanetScale Connect Host"
                            value={sqlHost}
                            onChange={setSqlHost}
                            placeholder="aws.connect.psdb.cloud"
                            theme={theme}
                          />
                          <InputField
                            label="Username (Service Token / Role Username)"
                            value={sqlUsername}
                            onChange={setSqlUsername}
                            placeholder="xxxxxxxxxxxx"
                            theme={theme}
                          />
                          <InputField
                            label="Password"
                            value={sqlPassword}
                            onChange={setSqlPassword}
                            placeholder="pscale_pw_xxxxxxxx"
                            type="password"
                            theme={theme}
                          />
                        </>
                      ) : (
                        <>
                          <InputField
                            label="Cloudflare Account ID"
                            value={d1AccountId}
                            onChange={setD1AccountId}
                            placeholder="32-char Account ID"
                            theme={theme}
                          />
                          <InputField
                            label="D1 Database ID"
                            value={d1DatabaseId}
                            onChange={setD1DatabaseId}
                            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                            theme={theme}
                          />
                          <InputField
                            label="Cloudflare API Token (D1 Edit)"
                            value={d1ApiToken}
                            onChange={setD1ApiToken}
                            placeholder="API Token"
                            type="password"
                            theme={theme}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    {dbTestMsg ? (
                      <p
                        className="text-[11.5px] font-bold mb-2.5 p-2 rounded-lg"
                        style={{
                          backgroundColor: dbTestMsg.ok ? "#ECFDF5" : "#FFF1F2",
                          color: dbTestMsg.ok ? "#059669" : "#E11D48",
                        }}
                      >
                        {dbTestMsg.text}
                      </p>
                    ) : null}

                    <div className="flex items-center justify-between gap-2">
                      {infraStatus.database.configured ? (
                        <button
                          type="button"
                          disabled={dbBusy}
                          onClick={() => void handleUnbindDatabase()}
                          className="px-3 py-2 text-[12px] font-bold bg-[#FFF0F0] text-[#E6675B] cursor-pointer"
                          style={{ borderRadius: 10 }}
                        >
                          {t("unbindBtn")}
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        disabled={dbBusy}
                        onClick={() => void handleSaveDatabase()}
                        className="px-4 py-2 text-[12px] font-extrabold cursor-pointer disabled:opacity-60 transition-transform active:scale-95"
                        style={{
                          backgroundColor: theme.primary,
                          color: primaryContrast,
                          borderRadius: 10,
                        }}
                      >
                        {dbBusy ? "..." : t("saveAndTestBtn")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* FORM 2: External Free Object Storage Bucket Form */}
                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                  }}
                >
                  <div className="space-y-3">
                    <div>
                      <h4 className="text-[14px] font-black" style={{ color: theme.text }}>
                        {t("bucketModalTitle")}
                      </h4>
                      <p className="text-[11px] mt-0.5" style={{ color: theme.subText }}>
                        {t("bucketModalDesc")}
                      </p>
                    </div>

                    {/* 7 Storage Bucket Presets */}
                    <div className="flex flex-wrap gap-1.5">
                      {STORAGE_PRESETS.map((preset) => {
                        const selected = s3Provider === preset.label;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setS3Provider(preset.label);
                              setS3Endpoint(preset.endpointHint);
                              setS3Region(preset.regionHint);
                              setS3ForcePathStyle(preset.forcePathStyle);
                              setBucketTestMsg(null);
                            }}
                            className="px-2.5 py-1 text-[11px] font-extrabold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: selected ? theme.primary : theme.accentSoft,
                              color: selected ? primaryContrast : theme.accent,
                              borderRadius: 8,
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected Storage Provider Guide */}
                    <div
                      className="p-2.5 rounded-lg text-[11px] leading-[17px] border"
                      style={{
                        backgroundColor: theme.cardBg,
                        borderColor: theme.border,
                        color: theme.subText,
                      }}
                    >
                      <div className="font-extrabold mb-0.5" style={{ color: theme.text }}>
                        {activeStoragePreset.label} · {activeStoragePreset.freeTier}
                      </div>
                      <p>{activeStoragePreset.guide}</p>
                    </div>

                    <div className="space-y-2.5">
                      <InputField
                        label="Endpoint (S3 / R2 / Supabase / B2 / Kodo / COS / OSS)"
                        value={s3Endpoint}
                        onChange={setS3Endpoint}
                        placeholder={activeStoragePreset.endpointHint}
                        theme={theme}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <InputField
                          label="Bucket Name"
                          value={s3Bucket}
                          onChange={setS3Bucket}
                          placeholder="blogverse-media"
                          theme={theme}
                        />
                        <InputField
                          label="Region"
                          value={s3Region}
                          onChange={setS3Region}
                          placeholder={activeStoragePreset.regionHint}
                          theme={theme}
                        />
                      </div>
                      <InputField
                        label="Access Key ID"
                        value={s3AccessKeyId}
                        onChange={setS3AccessKeyId}
                        placeholder="AccessKeyId"
                        theme={theme}
                      />
                      <InputField
                        label="Secret Access Key"
                        value={s3SecretKey}
                        onChange={setS3SecretKey}
                        placeholder="SecretAccessKey"
                        type="password"
                        theme={theme}
                      />
                      <InputField
                        label="Public CDN Base URL (可选 · 绑定外链加速域名)"
                        value={s3PublicBaseUrl}
                        onChange={setS3PublicBaseUrl}
                        placeholder="https://cdn.yourdomain.com"
                        theme={theme}
                      />
                      <label
                        className="flex items-center gap-2 text-[11.5px] font-bold cursor-pointer"
                        style={{ color: theme.text }}
                      >
                        <input
                          type="checkbox"
                          checked={s3ForcePathStyle}
                          onChange={(e) => setS3ForcePathStyle(e.target.checked)}
                        />
                        <span>Force Path-Style URL（R2 / Supabase / MinIO 推荐开启）</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    {bucketTestMsg ? (
                      <p
                        className="text-[11.5px] font-bold mb-2.5 p-2 rounded-lg"
                        style={{
                          backgroundColor: bucketTestMsg.ok ? "#ECFDF5" : "#FFF1F2",
                          color: bucketTestMsg.ok ? "#059669" : "#E11D48",
                        }}
                      >
                        {bucketTestMsg.text}
                      </p>
                    ) : null}

                    <div className="flex items-center justify-between gap-2">
                      {infraStatus.bucket.configured ? (
                        <button
                          type="button"
                          disabled={bucketBusy}
                          onClick={() => void handleUnbindBucket()}
                          className="px-3 py-2 text-[12px] font-bold bg-[#FFF0F0] text-[#E6675B] cursor-pointer"
                          style={{ borderRadius: 10 }}
                        >
                          {t("unbindBtn")}
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        disabled={bucketBusy}
                        onClick={() => void handleSaveBucket()}
                        className="px-4 py-2 text-[12px] font-extrabold cursor-pointer disabled:opacity-60 transition-transform active:scale-95"
                        style={{
                          backgroundColor: theme.primary,
                          color: primaryContrast,
                          borderRadius: 10,
                        }}
                      >
                        {bucketBusy ? "..." : t("saveAndTestBtn")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* Pages Static Upload Bundle & Guide Card */}
      <section
        className="mt-3.5 p-4"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
          boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 flex items-center justify-center shrink-0"
            style={{
              backgroundColor: theme.accentSoft,
              borderRadius: theme.borderRadius === 0 ? 0 : 12,
            }}
          >
            <FileArchive size={20} style={{ color: theme.accent }} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-[14px] font-black" style={{ color: theme.text }}>
              {t("pagesDeployTitle")}
            </h4>
            <p className="text-[11.5px] leading-[17px] mt-0.5" style={{ color: theme.subText }}>
              {t("pagesDeployDesc")}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={() => void handleDownloadPagesZip()}
                className="flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
                style={{
                  backgroundColor: theme.primary,
                  color: primaryContrast,
                  borderRadius: theme.borderRadius === 0 ? 0 : 10,
                }}
              >
                <Download size={14} />
                <span>{downloadingZip ? t("downloadingPagesZip") : t("downloadPagesZipBtn")}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPagesGuideModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-extrabold cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: theme.accentSoft,
                  color: theme.accent,
                  borderRadius: theme.borderRadius === 0 ? 0 : 10,
                }}
              >
                <Server size={14} />
                <span>{t("openPagesGuideBtn")}</span>
              </button>
            </div>
            {zipMsg ? (
              <p className="text-[11px] font-bold mt-2" style={{ color: theme.accent }}>
                ✓ {zipMsg}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Settings Area */}
      <div className="flex items-center justify-between mt-7 mb-3">
        <h3 className="text-[17px] font-black" style={{ color: theme.text }}>
          {t("settingsTitle")}
        </h3>
        <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
          {t("settingsSubtitle")}
        </span>
      </div>

      <section
        className="overflow-hidden"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
          boxShadow: theme.cardShadow ? theme.cardShadowCss : "none",
        }}
      >
        {/* Site Name */}
        <button
          type="button"
          onClick={() => {
            setNewSiteName(siteName);
            setShowSiteNameModal(true);
          }}
          className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Type size={19} style={{ color: theme.primary }} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                {t("siteNameLabel")}
              </div>
              <div className="text-[11.5px] mt-0.5 truncate" style={{ color: theme.subText }}>
                {t("siteNameCurrentPrefix")}
                {siteName}
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ color: theme.subText }} className="rtl:rotate-180" />
        </button>

        {/* Admin Display Name */}
        {isAdmin ? (
          <button
            type="button"
            onClick={() => {
              setNewAdminName(adminName || displayAuthorName);
              setUpdateExistingAuthor(true);
              setShowAdminNameModal(true);
            }}
            className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
            style={{ borderColor: theme.border }}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Edit3 size={19} style={{ color: theme.primary }} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                  {t("adminNameLabel")}
                </div>
                <div className="text-[11.5px] mt-0.5 truncate" style={{ color: theme.subText }}>
                  {t("adminNameCurrentPrefix")}
                  {displayAuthorName}
                </div>
              </div>
            </div>
            <ChevronRight size={18} style={{ color: theme.subText }} className="rtl:rotate-180" />
          </button>
        ) : null}

        {/* Avatar */}
        <button
          type="button"
          onClick={() => void handlePickAvatar()}
          className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <UserCircle size={19} style={{ color: theme.primary }} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                {t("avatarLabel")}
              </div>
              <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                {t("avatarDesc")}
              </div>
            </div>
          </div>
          <CloudUpload size={18} style={{ color: theme.accent }} />
        </button>

        {/* Global Wallpaper */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-3.5 border-b"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <ImageIcon size={19} style={{ color: theme.primary }} className="shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                {t("bgLabel")}
              </div>
              <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                {customBackground ? t("bgSetStatus") : t("bgDefaultStatus")}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handlePickBackground()}
              className="px-3 py-1.5 text-[11.5px] font-extrabold cursor-pointer"
              style={{
                backgroundColor: theme.accentSoft,
                color: theme.accent,
                borderRadius: theme.borderRadius === 0 ? 0 : 8,
              }}
            >
              {t("uploadImageBtn")}
            </button>
            {customBackground ? (
              <button
                type="button"
                onClick={() => setCustomBackground(null)}
                className="px-3 py-1.5 text-[11.5px] font-extrabold bg-[#FFF0F0] text-[#E6675B] cursor-pointer"
                style={{ borderRadius: theme.borderRadius === 0 ? 0 : 8 }}
              >
                {t("clearBgLabel")}
              </button>
            ) : null}
          </div>
        </div>

        {/* Cloud Sync */}
        <button
          type="button"
          onClick={() => void syncWithCloud()}
          className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {syncStatus === "syncing" ? (
              <RefreshCw size={19} style={{ color: theme.primary }} className="animate-spin shrink-0" />
            ) : syncStatus === "success" ? (
              <CloudCheck size={19} style={{ color: theme.accent }} className="shrink-0" />
            ) : (
              <CloudUpload
                size={19}
                style={{ color: syncStatus === "error" ? "#EF4444" : theme.primary }}
                className="shrink-0"
              />
            )}
            <div className="flex-1 min-w-0 pe-2">
              <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                {t("cloudSyncLabel")}
              </div>
              <div className="text-[11.5px] mt-0.5 truncate" style={{ color: theme.subText }}>
                {syncMessage || t("syncRealtimeHint")}
              </div>
            </div>
          </div>
          <ChevronRight size={18} style={{ color: theme.subText }} className="rtl:rotate-180" />
        </button>

        {/* Admin Password / Login + Explicit Logout Row */}
        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
              style={{ borderColor: theme.border }}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Lock size={19} style={{ color: theme.primary }} className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                    {t("changePwdLabel")}
                  </div>
                  <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                    {t("changePwdDesc")}
                  </div>
                </div>
              </div>
              <ChevronRight size={18} style={{ color: theme.subText }} className="rtl:rotate-180" />
            </button>

            <button
              type="button"
              onClick={adminLogout}
              className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
              style={{ borderColor: theme.border }}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <LogOut size={19} className="text-[#E6675B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold text-[#E6675B]">
                    {t("logoutLabel")}
                  </div>
                  <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                    {t("logoutDesc")}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 text-[11px] font-extrabold rounded-md bg-[#FFF0F0] text-[#E6675B]">
                {t("logoutLabel")}
              </span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setShowLoginModal(true)}
            className="w-full text-start flex items-center justify-between px-4 py-3.5 border-b cursor-pointer hover:opacity-90"
            style={{ borderColor: theme.border }}
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <Shield size={19} style={{ color: theme.accent }} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-[14px] font-extrabold" style={{ color: theme.accent }}>
                  {t("loginLabel")}
                </div>
                <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                  {t("loginDesc")}
                </div>
              </div>
            </div>
            <ChevronRight size={18} style={{ color: theme.accent }} className="rtl:rotate-180" />
          </button>
        )}

        {/* Timezone Selector */}
        <div className="px-4 py-3.5">
          <div className="flex items-center gap-3 mb-3">
            <Globe size={19} style={{ color: theme.primary }} className="shrink-0" />
            <div>
              <div className="text-[14px] font-extrabold" style={{ color: theme.text }}>
                {t("timezoneLabel")}
              </div>
              <div className="text-[11.5px] mt-0.5" style={{ color: theme.subText }}>
                {t("timezoneDesc")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {TIMEZONES.map((tz) => {
              const selected = tz.zone === timezone;
              return (
                <button
                  key={tz.zone}
                  type="button"
                  onClick={() => setTimezone(tz.zone)}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selected ? theme.primary : theme.cardBg,
                    borderColor: selected ? theme.primary : theme.border,
                    borderWidth: 1,
                    borderStyle: "solid",
                    color: selected ? primaryContrast : theme.subText,
                  }}
                >
                  {tz.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9-Language Selection (No Japanese; added Hindi, Arabic, German, French, Korean, Spanish) */}
      <div className="flex items-center justify-between gap-2 mt-7 mb-3">
        <h3 className="text-[17px] font-black shrink-0" style={{ color: theme.text }}>
          {t("languageSectionTitle")}
        </h3>
        <span className="text-[11px] font-bold truncate" style={{ color: theme.subText }}>
          {t("languageSectionDesc")}
        </span>
      </div>

      <div className={`grid gap-2 mb-4 ${isDesktop ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-3"}`}>
        {LANGUAGE_OPTIONS.map((item) => {
          const active = item.code === language;
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => setLanguage(item.code as SupportedLanguage)}
              className="py-2.5 px-2 flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-95"
              style={{
                backgroundColor: active ? theme.primary : theme.cardBg,
                borderColor: active ? theme.accent : theme.border,
                borderRadius: theme.borderRadius === 0 ? 0 : Math.min(theme.borderRadius, 14),
                borderWidth: active ? 2 : 1,
                borderStyle: theme.borderStyle || "solid",
              }}
            >
              <span className="text-[20px] mb-1">{item.flag}</span>
              <span
                className="text-[11.5px] font-bold text-center leading-tight"
                style={{ color: active ? primaryContrast : theme.text }}
              >
                {item.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* 10 Structural Theme Styles Switcher */}
      <div className="flex items-center justify-between gap-2 mt-7 mb-3">
        <h3 className="text-[17px] font-black shrink-0" style={{ color: theme.text }}>
          {t("themeSectionTitle")}
        </h3>
        <span className="text-[11px] font-bold truncate" style={{ color: theme.subText }}>
          {theme.name} · {theme.tagline}
        </span>
      </div>

      <div className={`grid gap-2.5 ${isDesktop ? "grid-cols-2 lg:grid-cols-5" : "grid-cols-2"}`}>
        {THEME_STYLES.map((item) => {
          const active = item.id === theme.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setThemeId(item.id)}
              className="text-start p-3 relative cursor-pointer transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: item.background,
                borderColor: active ? item.accent : item.border,
                borderWidth: active ? item.borderWidth + 1 : item.borderWidth,
                borderStyle: item.borderStyle || "solid",
                borderRadius: item.borderRadius,
                boxShadow: item.cardShadowCss,
              }}
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <div className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: item.primary }} />
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: item.accent }} />
                </div>
                <span
                  className="text-[9px] font-black px-1.5 py-0.5 uppercase"
                  style={{
                    backgroundColor: item.accentSoft,
                    color: item.accent,
                    borderRadius: item.tagRadius,
                  }}
                >
                  {item.fontDesign} · {item.borderStyle || "solid"}
                </span>
              </div>
              <div className="text-[13px] font-extrabold" style={{ color: item.text }}>
                {item.name}
              </div>
              <div className="text-[10px] mt-0.5 line-clamp-1" style={{ color: item.subText }}>
                {item.tagline}
              </div>
              {active ? (
                <span
                  className="absolute bottom-2 end-2 w-[18px] h-[18px] rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: item.accent,
                    color: getContrastText(item.accent),
                  }}
                >
                  <Check size={11} strokeWidth={3} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Recent Activities */}
      <div className="flex items-center justify-between mt-7 mb-3">
        <h3 className="text-[17px] font-black" style={{ color: theme.text }}>
          {t("recentActivitiesTitle")}
        </h3>
        <span className="text-[11px] font-bold" style={{ color: theme.subText }}>
          {likedIds.length} {t("recentLikesSuffix")}
        </span>
      </div>

      <section
        className="px-4"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.border,
          borderWidth: theme.borderWidth,
          borderStyle: theme.borderStyle || "solid",
          borderRadius: theme.borderRadius,
        }}
      >
        <div
          className="flex items-center gap-2.5 py-3.5 border-b"
          style={{ borderColor: theme.border }}
        >
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${theme.accent}1A` }}
          >
            <Bookmark size={16} style={{ color: theme.accent }} />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold leading-[18px]" style={{ color: theme.text }}>
              {t("savedActionLabel")}: {savedIds.length} {t("articlesUnit")}
            </div>
            <div className="text-[10.5px] mt-1" style={{ color: theme.subText }}>
              {t("todayLabel")}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 py-3.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: "rgba(230, 103, 91, 0.12)" }}
          >
            <Heart size={16} className="text-[#E6675B]" />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold leading-[18px]" style={{ color: theme.text }}>
              {t("likeCount")}: {likedIds.length}
            </div>
            <div className="text-[10.5px] mt-1" style={{ color: theme.subText }}>
              {t("yesterdayLabel")}
            </div>
          </div>
        </div>
      </section>



      {/* Pages & Docker Multi-Cloud Deployment Guide Modal */}
      {showPagesGuideModal ? (
        <ModalDialog
          title={t("pagesDeployTitle")}
          onClose={() => setShowPagesGuideModal(false)}
          cardBg={theme.cardBg}
          textColor={theme.text}
          subTextColor={theme.subText}
          borderRadius={theme.borderRadius}
          wide
        >
          <div className="flex flex-wrap gap-1.5 mb-3">
            {[
              { id: "github" as const, label: "GitHub Pages" },
              { id: "cf" as const, label: "Cloudflare Pages" },
              { id: "tencent" as const, label: "腾讯云 EdgeOne/COS" },
              { id: "aliyun" as const, label: "阿里云 ESA/OSS" },
              { id: "docker" as const, label: "Docker / Cloady / 独角鲸云" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGuideTab(tab.id)}
                className="px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer"
                style={{
                  backgroundColor: guideTab === tab.id ? theme.primary : theme.accentSoft,
                  color: guideTab === tab.id ? primaryContrast : theme.accent,
                  borderRadius: 8,
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            className="text-[12px] leading-[20px] p-3 rounded-xl space-y-2 max-h-[340px] overflow-y-auto"
            style={{ backgroundColor: theme.background, color: theme.text }}
          >
            {guideTab === "github" ? (
              <>
                <p className="font-extrabold">GitHub Pages 全自动一键部署：</p>
                <p>1. 将代码推送到 GitHub 仓库的 <code>main</code> 或 <code>master</code> 分支。</p>
                <p>2. 打开仓库 <strong>Settings → Pages</strong>，将 <strong>Source</strong> 切换为 <strong>GitHub Actions</strong>。</p>
                <p>3. 工作流 <code>.github/workflows/pages.yml</code> 会自动检测仓库子路径（<code>/&lt;repo&gt;/</code> 或自定义域名 <code>/</code>），构建并生成 <code>404.html</code> 与 <code>.nojekyll</code>，自动发布上线。</p>
                <p className="opacity-80">同时在 Actions 运行页底部 Artifacts 会输出根路径 <code>blogverse-pages-dist</code> 压缩包，可直接下载上传至其他云厂商。</p>
              </>
            ) : guideTab === "cf" ? (
              <>
                <p className="font-extrabold">方式 A：Cloudflare Pages 关联 GitHub 自动拉取（已彻底修复锁文件报错）：</p>
                <p>1. 已用 <code>pnpm@10.11.1</code> 重新生成匹配新版依赖的 <code>pnpm-lock.yaml</code> 与 <code>package-lock.json</code>，并配置 <code>.npmrc</code>、<code>.node-version</code> (Node 22)、<code>wrangler.jsonc</code> 与 <code>functions/api/*</code>，彻底解决 <code>ERR_PNPM_OUTDATED_LOCKFILE</code>（推送 GitHub 时请一并提交锁文件覆盖旧版）。</p>
                <p>2. 在 CF 控制台 → Workers &amp; Pages → 创建 → 连接到 Git，构建参数填写：</p>
                <p>• 构建命令 (Build command)：<code>npm run build</code>（兼容 <code>pnpm build</code> / <code>pnpm build:web</code>）</p>
                <p>• 输出目录 (Build output)：<code>dist</code></p>
                <p>• 环境变量（可选）：<code>PASSWORD=您的密码</code>；函数绑定（可选）：D1 变量名 <code>DB</code>，R2 变量名 <code>BUCKET</code>，KV 变量名 <code>KV</code>。</p>
                <p className="font-extrabold pt-1">方式 B：Cloudflare Pages 直接上传压缩包：</p>
                <p>点击下方「{t("downloadPagesZipBtn")}」，在 CF 控制台选择「上传资产 (Upload assets)」拖入 ZIP 即可。</p>
              </>
            ) : guideTab === "tencent" ? (
              <>
                <p className="font-extrabold">腾讯云 EdgeOne Pages / COS 静态网站上传：</p>
                <p>1. <strong>EdgeOne Pages（推荐）</strong>：控制台新建 Pages 项目 → 选择直接上传构建产物，上传解压后的 <code>dist</code> 文件夹（或连接 Git 仓库执行 <code>npm run build</code>）。</p>
                <p>2. <strong>腾讯云 COS</strong>：新建「公有读私有写」存储桶 → 开启「基础配置 → 静态网站」→ 默认首页填 <code>index.html</code>，错误文档填 <code>404.html</code>。</p>
                <p>3. 将下载包解压后的所有文件上传至存储桶根目录，或运行 <code>coscmd upload -r dist/ /</code>。</p>
              </>
            ) : guideTab === "aliyun" ? (
              <>
                <p className="font-extrabold">阿里云 ESA Pages / OSS 静态托管（已内置 esa.jsonc 与 esa-function.js）：</p>
                <p>1. <strong>阿里云 ESA Pages（Git 自动拉取）</strong>：仓库已内置 <code>esa.jsonc</code> 与入口 <code>esa-function.js</code>（自动指定 <code>npm install</code>、<code>npm run build</code>、输出目录 <code>./dist</code> 与 SPA 路由回退，解决 assets/function.js 缺失报错）。请在控制台确认根目录为 <code>/</code>，Node 版本选 <strong>22.x</strong>（已锁定 <code>&gt;=22.12.0</code>，勿用 Node 18）。</p>
                <p>2. <strong>阿里云 OSS / 直接上传</strong>：新建公共读 Bucket → 数据管理 → 静态页面 → 默认首页填 <code>index.html</code>，默认 404 页填 <code>404.html</code>，确保上传内容最顶层直接包含 <code>index.html</code>。</p>
                <p>3. 上传解压后的全部文件至 Bucket 根目录，或使用 <code>ossutil cp -r dist/ oss://bucket-name/ --update</code>。</p>
              </>
            ) : (
              <>
                <p className="font-extrabold">Docker / Fly.io / ClawCloud / 独角鲸云 VPS：</p>
                <p>1. <strong>正确端口与网络</strong>：标准端口 <code>3000</code>（生产容器同时兼听 <code>8080</code> 且支持 IPv4/IPv6 双栈，Fly.io 已内置 <code>fly.toml</code>，彻底解决拉取后打不开网页）。</p>
                <p>2. <strong>环境变量与内存要求</strong>：建议设置 <code>PASSWORD=您的密码</code>；镜像约 150MB，运行时仅占 50-90MB 内存，<strong>256MB 即可正常打开网页，推荐 512MB（不需要 1GB）</strong>，持久化路径 <code>/app/.data</code>。</p>
                <p>3. <strong>VPS / Fly.io 命令</strong>：</p>
                <pre className="p-2 rounded bg-black/85 text-emerald-300 text-[10.5px] overflow-x-auto">
{`# Docker / 独角鲸云 VPS
docker run -d --name blogverse --restart unless-stopped \\
  -p 3000:3000 -e PASSWORD=123456 \\
  -v blogverse_data:/app/.data \\
  ghcr.io/<owner>/<repo>:latest

# Fly.io (使用仓库 fly.toml)
fly launch --copy-config --no-deploy && fly secrets set PASSWORD=123456 && fly deploy`}
                </pre>
                <p>4. <strong>ClawCloud / Cloady / Zeabur</strong>：镜像填 <code>ghcr.io/&lt;owner&gt;/&lt;repo&gt;:latest</code>，端口 <code>3000</code>，内存 <code>256MB-512MB</code>，挂载卷 <code>/app/.data</code>。</p>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button
              type="button"
              onClick={() => void handleDownloadPagesZip()}
              className="px-3.5 py-2 text-[12px] font-extrabold cursor-pointer"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: 10,
              }}
            >
              {t("downloadPagesZipBtn")}
            </button>
            <button
              type="button"
              onClick={() => setShowPagesGuideModal(false)}
              className="px-3.5 py-2 text-[12px] font-bold cursor-pointer"
              style={{
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: 10,
                color: theme.subText,
              }}
            >
              {t("cancelButton")}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {/* Admin Login Modal */}
      {showLoginModal ? (
        <ModalDialog
          title={t("loginModalTitle")}
          onClose={() => setShowLoginModal(false)}
          cardBg={theme.cardBg}
          textColor={theme.text}
          subTextColor={theme.subText}
          borderRadius={theme.borderRadius}
        >
          <p className="text-[12.5px] leading-[18px] mb-4" style={{ color: theme.subText }}>
            {t("loginModalDesc")}
          </p>
          <input
            type="password"
            value={inputPassword}
            onChange={(e) => setInputPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleLogin();
            }}
            placeholder={t("pwdPlaceholder")}
            autoFocus
            className="w-full px-3.5 py-2.5 text-[14px] outline-none bg-transparent"
            style={{
              color: theme.text,
              borderColor: theme.border,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: 12,
            }}
          />
          {loginError ? <p className="text-[#E6675B] text-[12px] mt-2">{loginError}</p> : null}
          <div className="flex justify-end gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setShowLoginModal(false)}
              className="px-4 py-2 text-[13px] font-bold cursor-pointer"
              style={{
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: 10,
                color: theme.subText,
              }}
            >
              {t("cancelButton")}
            </button>
            <button
              type="button"
              disabled={loginBusy}
              onClick={() => void handleLogin()}
              className="px-4 py-2 text-[13px] font-extrabold cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: 10,
              }}
            >
              {loginBusy ? t("loginChecking") : t("confirmLogin")}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {/* Modify Password Modal */}
      {showPasswordModal ? (
        <ModalDialog
          title={t("changePwdModalTitle")}
          onClose={() => setShowPasswordModal(false)}
          cardBg={theme.cardBg}
          textColor={theme.text}
          subTextColor={theme.subText}
          borderRadius={theme.borderRadius}
        >
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={t("newPwdPlaceholder")}
            autoFocus
            className="w-full px-3.5 py-2.5 text-[14px] outline-none bg-transparent"
            style={{
              color: theme.text,
              borderColor: theme.border,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: 12,
            }}
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleChangePassword();
            }}
            placeholder={t("confirmPwdPlaceholder")}
            className="w-full px-3.5 py-2.5 text-[14px] outline-none bg-transparent mt-3"
            style={{
              color: theme.text,
              borderColor: theme.border,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: 12,
            }}
          />
          {passwordMsg ? (
            <p
              className="text-[12px] mt-2"
              style={{ color: passwordMsg === "OK" ? theme.accent : "#E6675B" }}
            >
              {passwordMsg === "OK" ? t("pwdUpdatedMsg") : passwordMsg}
            </p>
          ) : null}
          <div className="flex justify-end gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setShowPasswordModal(false)}
              className="px-4 py-2 text-[13px] font-bold cursor-pointer"
              style={{
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: 10,
                color: theme.subText,
              }}
            >
              {t("cancelButton")}
            </button>
            <button
              type="button"
              onClick={() => void handleChangePassword()}
              className="px-4 py-2 text-[13px] font-extrabold cursor-pointer"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: 10,
              }}
            >
              {t("savePwdButton")}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {/* Modify Site Name Modal */}
      {showSiteNameModal ? (
        <ModalDialog
          title={t("changeSiteNameTitle")}
          onClose={() => setShowSiteNameModal(false)}
          cardBg={theme.cardBg}
          textColor={theme.text}
          subTextColor={theme.subText}
          borderRadius={theme.borderRadius}
        >
          <p className="text-[12.5px] leading-[18px] mb-4" style={{ color: theme.subText }}>
            {t("siteNameModalDesc")}
          </p>
          <input
            type="text"
            value={newSiteName}
            onChange={(e) => setNewSiteName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (newSiteName.trim()) setSiteName(newSiteName.trim());
                setShowSiteNameModal(false);
              }
            }}
            placeholder={t("siteNamePlaceholder")}
            maxLength={24}
            autoFocus
            className="w-full px-3.5 py-2.5 text-[14px] outline-none bg-transparent"
            style={{
              color: theme.text,
              borderColor: theme.border,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: 12,
            }}
          />
          <div className="flex justify-end gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setShowSiteNameModal(false)}
              className="px-4 py-2 text-[13px] font-bold cursor-pointer"
              style={{
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: 10,
                color: theme.subText,
              }}
            >
              {t("cancelButton")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (newSiteName.trim()) setSiteName(newSiteName.trim());
                setShowSiteNameModal(false);
              }}
              className="px-4 py-2 text-[13px] font-extrabold cursor-pointer"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: 10,
              }}
            >
              {t("confirmSave")}
            </button>
          </div>
        </ModalDialog>
      ) : null}

      {/* Modify Admin Name Modal */}
      {showAdminNameModal ? (
        <ModalDialog
          title={t("changeAdminNameTitle")}
          onClose={() => setShowAdminNameModal(false)}
          cardBg={theme.cardBg}
          textColor={theme.text}
          subTextColor={theme.subText}
          borderRadius={theme.borderRadius}
        >
          <p className="text-[12.5px] leading-[18px] mb-4" style={{ color: theme.subText }}>
            {t("adminNameModalDesc")}
          </p>
          <input
            type="text"
            value={newAdminName}
            onChange={(e) => setNewAdminName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newAdminName.trim()) {
                setAdminName(newAdminName.trim(), updateExistingAuthor);
                setShowAdminNameModal(false);
              }
            }}
            placeholder={t("adminNamePlaceholder")}
            maxLength={24}
            autoFocus
            className="w-full px-3.5 py-2.5 text-[14px] outline-none bg-transparent"
            style={{
              color: theme.text,
              borderColor: theme.border,
              borderWidth: 1,
              borderStyle: "solid",
              borderRadius: 12,
            }}
          />
          <label className="flex items-center gap-2 mt-3.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={updateExistingAuthor}
              onChange={(e) => setUpdateExistingAuthor(e.target.checked)}
              className="w-4 h-4 accent-current"
              style={{ accentColor: theme.primary }}
            />
            <span className="text-[12px] font-bold" style={{ color: theme.subText }}>
              {t("updateExistingAuthorLabel")}
            </span>
          </label>
          <div className="flex justify-end gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setShowAdminNameModal(false)}
              className="px-4 py-2 text-[13px] font-bold cursor-pointer"
              style={{
                borderColor: theme.border,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: 10,
                color: theme.subText,
              }}
            >
              {t("cancelButton")}
            </button>
            <button
              type="button"
              onClick={() => {
                if (newAdminName.trim()) {
                  setAdminName(newAdminName.trim(), updateExistingAuthor);
                }
                setShowAdminNameModal(false);
              }}
              className="px-4 py-2 text-[13px] font-extrabold cursor-pointer"
              style={{
                backgroundColor: theme.primary,
                color: primaryContrast,
                borderRadius: 10,
              }}
            >
              {t("confirmSave")}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  theme,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  type?: string;
  theme: { text: string; subText: string; border: string };
}) {
  return (
    <div>
      <label className="block text-[11px] font-extrabold mb-1" style={{ color: theme.subText }}>
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-[13px] outline-none bg-transparent"
        style={{
          color: theme.text,
          borderColor: theme.border,
          borderWidth: 1,
          borderStyle: "solid",
          borderRadius: 10,
        }}
      />
    </div>
  );
}

function ModalDialog({
  title,
  onClose,
  cardBg,
  textColor,
  subTextColor,
  borderRadius,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  cardBg: string;
  textColor: string;
  subTextColor: string;
  borderRadius: number;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`w-full ${wide ? "max-w-[500px]" : "max-w-[380px]"} p-5 shadow-2xl max-h-[90vh] overflow-y-auto`}
        style={{
          backgroundColor: cardBg,
          borderRadius: borderRadius === 0 ? 0 : 22,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[17px] font-black" style={{ color: textColor }}>
            {title}
          </h4>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 cursor-pointer"
          >
            <X size={20} style={{ color: subTextColor }} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
