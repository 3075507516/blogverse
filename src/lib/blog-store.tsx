import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { articles as initialArticles, type Article, type Topic } from "@/lib/blog-data";
import {
  LANGUAGE_OPTIONS,
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguage,
  TRANSLATIONS,
} from "@/lib/i18n";
import { THEME_STYLES, type ThemeStyle } from "@/lib/theme-presets";

export interface BlogDraft {
  title: string;
  body: string;
  topic: Exclude<Topic, "全部">;
  images: string[];
  savedAt: string;
}

export type LayoutMode = "mobile" | "desktop";

export type DatabaseProviderId =
  | "d1"
  | "supabase"
  | "neon"
  | "turso"
  | "tidb"
  | "planetscale";

export interface InfraProbeStatus {
  loading: boolean;
  lastCheckedAt: number | null;
  database: {
    configured: boolean;
    connected: boolean;
    provider: string;
    providerId?: DatabaseProviderId;
    label: string;
    latencyMs?: number;
    databaseIdMasked?: string;
  };
  bucket: {
    configured: boolean;
    connected: boolean;
    provider: string;
    bucketName?: string;
    endpoint?: string;
    publicBaseUrl?: string;
    label: string;
    latencyMs?: number;
  };
}

export interface ObjectStorageBindInput {
  provider: string;
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  forcePathStyle?: boolean;
}

export interface D1BindInput {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export interface ExternalDatabaseBindInput {
  provider: DatabaseProviderId;
  accountId?: string;
  databaseId?: string;
  apiToken?: string;
  supabaseUrl?: string;
  supabaseKey?: string;
  connectionString?: string;
  tursoUrl?: string;
  tursoToken?: string;
  host?: string;
  username?: string;
  password?: string;
  database?: string;
}

export interface SyncedSiteConfig {
  siteName?: string;
  adminName?: string;
  userAvatar?: string;
  customBackground?: string | null;
  themeId?: string;
  language?: SupportedLanguage;
  timezone?: string;
  savedIds?: string[];
  likedIds?: string[];
  readIds?: string[];
  updatedAt?: number;
}

const STORAGE_KEYS = {
  ARTICLES: "blogverse/articles_v2",
  SAVED_IDS: "blogverse/saved_ids_v2",
  LIKED_IDS: "blogverse/liked_ids_v2",
  READ_IDS: "blogverse/read_ids_v2",
  DRAFT: "blogverse/local_draft_v2",
  ADMIN_LOGGED_IN: "blogverse/admin_logged_in_v2",
  ADMIN_PASSWORD: "blogverse/admin_password_v2",
  SITE_NAME: "blogverse/site_name_v2",
  ADMIN_NAME: "blogverse/admin_name_v2",
  USER_AVATAR: "blogverse/user_avatar_v2",
  CUSTOM_BACKGROUND: "blogverse/custom_background_v2",
  THEME_ID: "blogverse/theme_id_v2",
  TIMEZONE: "blogverse/timezone_v2",
  LANGUAGE: "blogverse/language_v2",
  LAYOUT_MODE: "blogverse/layout_mode_v2",
  UPDATED_AT: "blogverse/updated_at_v2",
};

const SYNC_CHANNEL_NAME = "blogverse-realtime-sync";
const SYNC_POLL_INTERVAL_MS = 8000;
const SYNC_PUSH_DEBOUNCE_MS = 350;
const REMOTE_SYNC_SOURCES = new Set([
  "d1",
  "supabase",
  "neon",
  "turso",
  "tidb",
  "planetscale",
  "file",
  "kv",
]);
const DEFAULT_AUTHOR_NAMES = new Set(["沐言", "Muyan", "मुयान", "مويان", "무얀"]);

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota errors cleanly
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function parseJsonArray<T = string>(raw: string | null): T[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

interface BlogStoreValue {
  articles: Article[];
  getArticle: (id: string) => Article | undefined;
  createArticle: (
    article: Omit<Article, "id" | "published" | "duration" | "readMinutes" | "likes" | "coverIndex">,
  ) => string;
  updateArticle: (id: string, updates: Partial<Article>) => void;
  deleteArticle: (id: string) => void;

  savedIds: string[];
  likedIds: string[];
  readIds: string[];
  toggleSaved: (id: string) => void;
  toggleLiked: (id: string) => void;
  markRead: (id: string) => void;

  draft: BlogDraft | null;
  isDraftLoaded: boolean;
  draftSavedAt: string | null;
  saveDraft: (draft: Pick<BlogDraft, "title" | "body" | "topic" | "images">) => void;
  clearDraft: () => void;

  isAdmin: boolean;
  adminLogin: (password: string) => Promise<boolean>;
  adminLogout: () => void;
  changeAdminPassword: (newPassword: string) => Promise<{ ok: boolean; message: string }>;

  siteName: string;
  setSiteName: (name: string) => void;
  adminName: string;
  displayAuthorName: string;
  setAdminName: (name: string, updateExistingArticles?: boolean) => void;
  userAvatar: string;
  setUserAvatar: (avatar: string) => void;
  customBackground: string | null;
  setCustomBackground: (bg: string | null) => void;

  theme: ThemeStyle;
  setThemeId: (id: string) => void;

  language: SupportedLanguage;
  isRtl: boolean;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (key: string) => string;

  layoutMode: LayoutMode;
  setLayoutMode: (mode: LayoutMode) => void;
  toggleLayoutMode: () => void;

  timezone: string;
  setTimezone: (zone: string) => void;
  currentTimeString: string;
  currentDateString: string;

  syncStatus: "idle" | "syncing" | "success" | "error";
  syncMessage: string | null;
  lastSyncedAt: number | null;
  syncWithCloud: () => Promise<boolean>;

  infraStatus: InfraProbeStatus;
  refreshInfraStatus: () => Promise<void>;
  bindObjectStorage: (input: ObjectStorageBindInput) => Promise<{ ok: boolean; message: string }>;
  unbindObjectStorage: () => Promise<{ ok: boolean; message: string }>;
  bindDatabase: (input: ExternalDatabaseBindInput) => Promise<{ ok: boolean; message: string }>;
  unbindDatabase: () => Promise<{ ok: boolean; message: string }>;
  bindD1Database: (input: D1BindInput) => Promise<{ ok: boolean; message: string }>;
  unbindD1Database: () => Promise<{ ok: boolean; message: string }>;
  uploadImageAsset: (dataUrl: string) => Promise<string>;
}

const BlogStoreContext = createContext<BlogStoreValue | null>(null);

const DEFAULT_ADMIN_PASSWORD = import.meta.env.VITE_PASSWORD || "123456";

function getInitialLayoutMode(): LayoutMode {
  if (typeof window === "undefined") return "mobile";
  const stored = safeGetItem(STORAGE_KEYS.LAYOUT_MODE);
  if (stored === "mobile" || stored === "desktop") return stored;
  return window.innerWidth >= 900 ? "desktop" : "mobile";
}

interface SnapshotState {
  articles: Article[];
  savedIds: string[];
  likedIds: string[];
  readIds: string[];
  siteName: string;
  adminName: string;
  userAvatar: string;
  customBackground: string | null;
  themeId: string;
  language: SupportedLanguage;
  timezone: string;
  isAdmin: boolean;
  adminPassword: string;
}

export function BlogProvider({ children }: { children: ReactNode }) {
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [savedIds, setSavedIds] = useState<string[]>(["good-interface"]);
  const [likedIds, setLikedIds] = useState<string[]>(["quiet-work"]);
  const [readIds, setReadIds] = useState<string[]>(["small-systems"]);

  const [draft, setDraft] = useState<BlogDraft | null>(null);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPassword, setAdminPassword] = useState(DEFAULT_ADMIN_PASSWORD);

  const [siteName, setSiteNameState] = useState("文字星球");
  const [adminName, setAdminNameState] = useState("");
  const [userAvatar, setUserAvatarState] = useState("");
  const [customBackground, setCustomBackgroundState] = useState<string | null>(null);
  const [themeId, setThemeIdState] = useState<string>("xuan-paper");
  const [language, setLanguageState] = useState<SupportedLanguage>("zh-CN");
  const [layoutMode, setLayoutModeState] = useState<LayoutMode>(() => getInitialLayoutMode());
  const [timezone, setTimezoneState] = useState<string>("Asia/Shanghai");

  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "success" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [infraStatus, setInfraStatus] = useState<InfraProbeStatus>({
    loading: true,
    lastCheckedAt: null,
    database: {
      configured: false,
      connected: false,
      provider: "Local Storage",
      label: "Checking...",
    },
    bucket: {
      configured: false,
      connected: false,
      provider: "Not Bound",
      label: "Checking...",
    },
  });

  const [now, setNow] = useState<Date>(() => new Date());

  const senderIdRef = useRef<string>(
    `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastAppliedUpdatedAtRef = useRef<number>(0);
  const pushTimerRef = useRef<number | null>(null);
  const isPushingRef = useRef<boolean>(false);
  const hasPendingPushRef = useRef<boolean>(false);
  const hasBackendSyncRef = useRef<boolean>(false);

  const stateRef = useRef<SnapshotState>({
    articles,
    savedIds,
    likedIds,
    readIds,
    siteName,
    adminName,
    userAvatar,
    customBackground,
    themeId,
    language,
    timezone,
    isAdmin,
    adminPassword,
  });

  useEffect(() => {
    stateRef.current = {
      articles,
      savedIds,
      likedIds,
      readIds,
      siteName,
      adminName,
      userAvatar,
      customBackground,
      themeId,
      language,
      timezone,
      isAdmin,
      adminPassword,
    };
  }, [
    articles,
    savedIds,
    likedIds,
    readIds,
    siteName,
    adminName,
    userAvatar,
    customBackground,
    themeId,
    language,
    timezone,
    isAdmin,
    adminPassword,
  ]);

  const tRef = useRef<(key: string) => string>((key) => key);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentTheme = useMemo(() => {
    return THEME_STYLES.find((item) => item.id === themeId) || THEME_STYLES[0];
  }, [themeId]);

  const isRtl = useMemo(() => {
    return Boolean(LANGUAGE_OPTIONS.find((l) => l.code === language)?.rtl);
  }, [language]);

  const t = useMemo(() => {
    const dict = TRANSLATIONS[language] || TRANSLATIONS["zh-CN"];
    return (key: string): string =>
      dict[key] || TRANSLATIONS["en-US"][key] || TRANSLATIONS["zh-CN"][key] || key;
  }, [language]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Keep document title, lang, and dir synchronized across the browser tab
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = siteName || "BlogVerse";
      document.documentElement.lang = language;
      document.documentElement.dir = isRtl ? "rtl" : "ltr";
    }
  }, [isRtl, language, siteName]);

  const displayAuthorName = useMemo(() => {
    const trimmed = adminName.trim();
    return trimmed || t("authorPenName");
  }, [adminName, t]);

  const buildConfigFromSnapshot = useCallback(
    (snap: SnapshotState, updatedAt: number): SyncedSiteConfig => ({
      siteName: snap.siteName,
      adminName: snap.adminName,
      userAvatar: snap.userAvatar,
      customBackground: snap.customBackground,
      themeId: snap.themeId,
      language: snap.language,
      timezone: snap.timezone,
      savedIds: snap.savedIds,
      likedIds: snap.likedIds,
      readIds: snap.readIds,
      updatedAt,
    }),
    [],
  );

  const applyRemoteState = useCallback(
    (
      remoteArticles: Article[] | null | undefined,
      remoteConfig: SyncedSiteConfig | null | undefined,
      remoteUpdatedAt: number,
      force = false,
    ): boolean => {
      const incomingTs =
        typeof remoteUpdatedAt === "number" && remoteUpdatedAt > 0
          ? remoteUpdatedAt
          : typeof remoteConfig?.updatedAt === "number" && remoteConfig.updatedAt > 0
            ? remoteConfig.updatedAt
            : 0;

      if (!force && incomingTs > 0 && incomingTs <= lastAppliedUpdatedAtRef.current) {
        return false;
      }

      let changed = false;

      if (Array.isArray(remoteArticles)) {
        setArticles(remoteArticles);
        safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(remoteArticles));
        stateRef.current.articles = remoteArticles;
        changed = true;
      }

      if (remoteConfig && typeof remoteConfig === "object") {
        if (typeof remoteConfig.siteName === "string" && remoteConfig.siteName.trim()) {
          setSiteNameState(remoteConfig.siteName);
          safeSetItem(STORAGE_KEYS.SITE_NAME, remoteConfig.siteName);
          stateRef.current.siteName = remoteConfig.siteName;
          changed = true;
        }
        if (typeof remoteConfig.adminName === "string") {
          setAdminNameState(remoteConfig.adminName);
          if (remoteConfig.adminName) {
            safeSetItem(STORAGE_KEYS.ADMIN_NAME, remoteConfig.adminName);
          } else {
            safeRemoveItem(STORAGE_KEYS.ADMIN_NAME);
          }
          stateRef.current.adminName = remoteConfig.adminName;
          changed = true;
        }
        if (typeof remoteConfig.userAvatar === "string") {
          setUserAvatarState(remoteConfig.userAvatar);
          if (remoteConfig.userAvatar) {
            safeSetItem(STORAGE_KEYS.USER_AVATAR, remoteConfig.userAvatar);
          } else {
            safeRemoveItem(STORAGE_KEYS.USER_AVATAR);
          }
          stateRef.current.userAvatar = remoteConfig.userAvatar;
          changed = true;
        }
        if (remoteConfig.customBackground !== undefined) {
          const nextBg = remoteConfig.customBackground || null;
          setCustomBackgroundState(nextBg);
          if (nextBg) {
            safeSetItem(STORAGE_KEYS.CUSTOM_BACKGROUND, nextBg);
          } else {
            safeRemoveItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
          }
          stateRef.current.customBackground = nextBg;
          changed = true;
        }
        if (
          typeof remoteConfig.themeId === "string" &&
          THEME_STYLES.some((item) => item.id === remoteConfig.themeId)
        ) {
          setThemeIdState(remoteConfig.themeId);
          safeSetItem(STORAGE_KEYS.THEME_ID, remoteConfig.themeId);
          stateRef.current.themeId = remoteConfig.themeId;
          changed = true;
        }
        if (
          typeof remoteConfig.language === "string" &&
          SUPPORTED_LANGUAGE_CODES.includes(remoteConfig.language as SupportedLanguage)
        ) {
          const nextLang = remoteConfig.language as SupportedLanguage;
          setLanguageState(nextLang);
          safeSetItem(STORAGE_KEYS.LANGUAGE, nextLang);
          stateRef.current.language = nextLang;
          changed = true;
        }
        if (typeof remoteConfig.timezone === "string" && remoteConfig.timezone.trim()) {
          setTimezoneState(remoteConfig.timezone);
          safeSetItem(STORAGE_KEYS.TIMEZONE, remoteConfig.timezone);
          stateRef.current.timezone = remoteConfig.timezone;
          changed = true;
        }
        if (Array.isArray(remoteConfig.savedIds)) {
          setSavedIds(remoteConfig.savedIds);
          safeSetItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(remoteConfig.savedIds));
          stateRef.current.savedIds = remoteConfig.savedIds;
          changed = true;
        }
        if (Array.isArray(remoteConfig.likedIds)) {
          setLikedIds(remoteConfig.likedIds);
          safeSetItem(STORAGE_KEYS.LIKED_IDS, JSON.stringify(remoteConfig.likedIds));
          stateRef.current.likedIds = remoteConfig.likedIds;
          changed = true;
        }
        if (Array.isArray(remoteConfig.readIds)) {
          setReadIds(remoteConfig.readIds);
          safeSetItem(STORAGE_KEYS.READ_IDS, JSON.stringify(remoteConfig.readIds));
          stateRef.current.readIds = remoteConfig.readIds;
          changed = true;
        }
      }

      if (incomingTs > lastAppliedUpdatedAtRef.current) {
        lastAppliedUpdatedAtRef.current = incomingTs;
        safeSetItem(STORAGE_KEYS.UPDATED_AT, String(incomingTs));
      }
      if (changed) {
        setLastSyncedAt(Date.now());
      }
      return changed;
    },
    [],
  );

  const broadcastState = useCallback(
    (updatedAt: number) => {
      const snap = stateRef.current;
      try {
        channelRef.current?.postMessage({
          type: "state-update",
          senderId: senderIdRef.current,
          articles: snap.articles,
          config: buildConfigFromSnapshot(snap, updatedAt),
          updatedAt,
        });
      } catch {
        // Ignore BroadcastChannel errors
      }
    },
    [buildConfigFromSnapshot],
  );

  const pushSnapshotToCloud = useCallback(
    async (silent = false): Promise<boolean> => {
      const snap = stateRef.current;
      if (!snap.isAdmin) return false;

      if (!silent) {
        setSyncStatus("syncing");
        setSyncMessage(tRef.current("syncingMsg"));
      }
      isPushingRef.current = true;
      const pushTs = Math.max(Date.now(), lastAppliedUpdatedAtRef.current + 1);
      lastAppliedUpdatedAtRef.current = pushTs;
      safeSetItem(STORAGE_KEYS.UPDATED_AT, String(pushTs));

      try {
        const postRes = await fetch("/api/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-password": snap.adminPassword,
          },
          body: JSON.stringify({
            articles: snap.articles,
            updatedAt: pushTs,
            config: buildConfigFromSnapshot(snap, pushTs),
          }),
        });

        const ctype = postRes.headers.get("content-type") || "";
        if (!ctype.includes("application/json")) {
          hasBackendSyncRef.current = false;
          setSyncStatus("idle");
          setSyncMessage(tRef.current("syncLightLocal"));
          return false;
        }

        if (postRes.status === 401) {
          setSyncStatus("error");
          setSyncMessage(tRef.current("syncAuthErrorMsg"));
          return false;
        }

        if (!postRes.ok) {
          setSyncStatus("error");
          setSyncMessage(tRef.current("syncFailedMsg"));
          return false;
        }

        const postJson = await postRes.json();
        if (postJson.ok) {
          hasBackendSyncRef.current = true;
          const serverTs = Number(postJson.updatedAt || postJson.timestamp || pushTs);
          if (serverTs > lastAppliedUpdatedAtRef.current) {
            lastAppliedUpdatedAtRef.current = serverTs;
            safeSetItem(STORAGE_KEYS.UPDATED_AT, String(serverTs));
          }
          setLastSyncedAt(Date.now());
          setSyncStatus("success");
          setSyncMessage(`${tRef.current("syncSuccessMsg")} (${postJson.syncedTo || "cloud"})`);
          return true;
        }

        setSyncStatus("error");
        setSyncMessage(postJson.error || tRef.current("syncFailedMsg"));
        return false;
      } catch (err: unknown) {
        if (!silent) {
          setSyncStatus("error");
          setSyncMessage(err instanceof Error ? err.message : tRef.current("syncFailedMsg"));
        }
        return false;
      } finally {
        isPushingRef.current = false;
      }
    },
    [buildConfigFromSnapshot],
  );

  const scheduleRealtimeSync = useCallback(
    (allowGuestBroadcast = true) => {
      const nextTs = Math.max(Date.now(), lastAppliedUpdatedAtRef.current + 1);
      lastAppliedUpdatedAtRef.current = nextTs;
      safeSetItem(STORAGE_KEYS.UPDATED_AT, String(nextTs));

      if (allowGuestBroadcast) {
        broadcastState(nextTs);
      }

      if (!stateRef.current.isAdmin) {
        return;
      }

      hasPendingPushRef.current = true;
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
      pushTimerRef.current = window.setTimeout(() => {
        pushTimerRef.current = null;
        hasPendingPushRef.current = false;
        void pushSnapshotToCloud(true);
      }, SYNC_PUSH_DEBOUNCE_MS);
    },
    [broadcastState, pushSnapshotToCloud],
  );

  const pullFromCloud = useCallback(
    async (silent = true): Promise<{ ok: boolean; hasRemote: boolean }> => {
      if (isPushingRef.current || hasPendingPushRef.current) {
        return { ok: true, hasRemote: hasBackendSyncRef.current };
      }
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        const ctype = res.headers.get("content-type") || "";
        if (!res.ok || !ctype.includes("application/json")) {
          if (!silent) {
            setSyncStatus("idle");
            setSyncMessage(tRef.current("syncLightLocal"));
          }
          return { ok: false, hasRemote: false };
        }
        const json = await res.json();
        if (!json || !json.ok) {
          return { ok: false, hasRemote: false };
        }

        const isRemote = REMOTE_SYNC_SOURCES.has(String(json.source));
        hasBackendSyncRef.current = isRemote;

        if (isRemote) {
          const remoteTs = Number(json.updatedAt || json.config?.updatedAt || 0);
          const applied = applyRemoteState(json.articles, json.config, remoteTs, false);
          if (applied || lastAppliedUpdatedAtRef.current === 0) {
            setLastSyncedAt(Date.now());
          }
          setSyncStatus("success");
          if (!silent) {
            setSyncMessage(tRef.current("syncDoneMsg"));
          }
          return { ok: true, hasRemote: true };
        }

        return { ok: true, hasRemote: false };
      } catch {
        if (!silent) {
          setSyncStatus("error");
          setSyncMessage(tRef.current("syncFailedMsg"));
        }
        return { ok: false, hasRemote: false };
      }
    },
    [applyRemoteState],
  );

  const refreshInfraStatus = useCallback(async () => {
    setInfraStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("application/json")) {
        const json = await res.json();
        if (json.ok) {
          setInfraStatus({
            loading: false,
            lastCheckedAt: Date.now(),
            database: json.database,
            bucket: json.bucket,
          });
          return;
        }
      }
      setInfraStatus({
        loading: false,
        lastCheckedAt: Date.now(),
        database: {
          configured: false,
          connected: false,
          provider: "Static SPA",
          label: "Static deployment (browser local persistence)",
        },
        bucket: {
          configured: false,
          connected: false,
          provider: "Static SPA",
          label: "Connect Node server or Cloudflare R2 binding for bucket storage",
        },
      });
    } catch {
      setInfraStatus({
        loading: false,
        lastCheckedAt: Date.now(),
        database: {
          configured: false,
          connected: false,
          provider: "Offline",
          label: "Status endpoint unreachable",
        },
        bucket: {
          configured: false,
          connected: false,
          provider: "Offline",
          label: "Status endpoint unreachable",
        },
      });
    }
  }, []);

  // Hydrate from localStorage, wire BroadcastChannel + storage events, and start real-time sync
  useEffect(() => {
    try {
      const parsedArticles = parseJsonArray<Article>(safeGetItem(STORAGE_KEYS.ARTICLES));
      const parsedSaved = parseJsonArray<string>(safeGetItem(STORAGE_KEYS.SAVED_IDS));
      const parsedLiked = parseJsonArray<string>(safeGetItem(STORAGE_KEYS.LIKED_IDS));
      const parsedRead = parseJsonArray<string>(safeGetItem(STORAGE_KEYS.READ_IDS));
      const storedDraft = safeGetItem(STORAGE_KEYS.DRAFT);
      const storedAdminLogged = safeGetItem(STORAGE_KEYS.ADMIN_LOGGED_IN);
      const storedAdminPwd = safeGetItem(STORAGE_KEYS.ADMIN_PASSWORD);
      const storedSiteName = safeGetItem(STORAGE_KEYS.SITE_NAME);
      const storedAdminName = safeGetItem(STORAGE_KEYS.ADMIN_NAME);
      const storedAvatar = safeGetItem(STORAGE_KEYS.USER_AVATAR);
      const storedBg = safeGetItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
      const storedThemeId = safeGetItem(STORAGE_KEYS.THEME_ID);
      const storedTz = safeGetItem(STORAGE_KEYS.TIMEZONE);
      const storedLang = safeGetItem(STORAGE_KEYS.LANGUAGE);
      const storedUpdatedAt = Number(safeGetItem(STORAGE_KEYS.UPDATED_AT) || 0);

      if (storedUpdatedAt > 0) {
        lastAppliedUpdatedAtRef.current = storedUpdatedAt;
      }

      // Allow empty array [] so deleting all articles persists accurately
      if (parsedArticles !== null) {
        setArticles(parsedArticles);
        stateRef.current.articles = parsedArticles;
      }
      if (parsedSaved !== null) {
        setSavedIds(parsedSaved);
        stateRef.current.savedIds = parsedSaved;
      }
      if (parsedLiked !== null) {
        setLikedIds(parsedLiked);
        stateRef.current.likedIds = parsedLiked;
      }
      if (parsedRead !== null) {
        setReadIds(parsedRead);
        stateRef.current.readIds = parsedRead;
      }
      if (storedDraft) {
        try {
          const parsed = JSON.parse(storedDraft);
          setDraft({
            title: parsed.title || "",
            body: parsed.body || "",
            topic: parsed.topic || "生活",
            images: Array.isArray(parsed.images) ? parsed.images : [],
            savedAt: parsed.savedAt || "12:00",
          });
          setDraftSavedAt(parsed.savedAt || "12:00");
        } catch {
          // ignore
        }
      }
      if (storedAdminLogged === "true") {
        setIsAdmin(true);
        stateRef.current.isAdmin = true;
      }
      if (storedAdminPwd) {
        setAdminPassword(storedAdminPwd);
        stateRef.current.adminPassword = storedAdminPwd;
      }
      if (storedSiteName) {
        setSiteNameState(storedSiteName);
        stateRef.current.siteName = storedSiteName;
      }
      if (storedAdminName !== null) {
        setAdminNameState(storedAdminName);
        stateRef.current.adminName = storedAdminName;
      }
      if (storedAvatar) {
        setUserAvatarState(storedAvatar);
        stateRef.current.userAvatar = storedAvatar;
      }
      if (storedBg) {
        setCustomBackgroundState(storedBg);
        stateRef.current.customBackground = storedBg;
      }
      if (storedThemeId && THEME_STYLES.some((item) => item.id === storedThemeId)) {
        setThemeIdState(storedThemeId);
        stateRef.current.themeId = storedThemeId;
      }
      if (storedTz) {
        setTimezoneState(storedTz);
        stateRef.current.timezone = storedTz;
      }
      if (storedLang && SUPPORTED_LANGUAGE_CODES.includes(storedLang as SupportedLanguage)) {
        setLanguageState(storedLang as SupportedLanguage);
        stateRef.current.language = storedLang as SupportedLanguage;
      }
    } finally {
      setIsDraftLoaded(true);
    }

    void refreshInfraStatus();
    void pullFromCloud(true);

    // Cross-tab instant real-time sync via BroadcastChannel
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channelRef.current = channel;
        channel.onmessage = (event) => {
          const msg = event.data;
          if (!msg || msg.type !== "state-update" || msg.senderId === senderIdRef.current) {
            return;
          }
          applyRemoteState(msg.articles, msg.config, Number(msg.updatedAt || 0), false);
        };
      } catch {
        channel = null;
      }
    }

    // Fallback cross-tab sync via localStorage 'storage' event
    const handleStorage = (event: StorageEvent) => {
      if (!event.key) return;
      if (event.key === STORAGE_KEYS.ARTICLES) {
        const next = parseJsonArray<Article>(event.newValue);
        if (next !== null) {
          setArticles(next);
          stateRef.current.articles = next;
        }
      } else if (event.key === STORAGE_KEYS.SITE_NAME && event.newValue) {
        setSiteNameState(event.newValue);
        stateRef.current.siteName = event.newValue;
      } else if (event.key === STORAGE_KEYS.ADMIN_NAME) {
        const val = event.newValue || "";
        setAdminNameState(val);
        stateRef.current.adminName = val;
      } else if (event.key === STORAGE_KEYS.USER_AVATAR) {
        const val = event.newValue || "";
        setUserAvatarState(val);
        stateRef.current.userAvatar = val;
      } else if (event.key === STORAGE_KEYS.CUSTOM_BACKGROUND) {
        const val = event.newValue || null;
        setCustomBackgroundState(val);
        stateRef.current.customBackground = val;
      } else if (
        event.key === STORAGE_KEYS.THEME_ID &&
        event.newValue &&
        THEME_STYLES.some((item) => item.id === event.newValue)
      ) {
        setThemeIdState(event.newValue);
        stateRef.current.themeId = event.newValue;
      } else if (
        event.key === STORAGE_KEYS.LANGUAGE &&
        event.newValue &&
        SUPPORTED_LANGUAGE_CODES.includes(event.newValue as SupportedLanguage)
      ) {
        const nextLang = event.newValue as SupportedLanguage;
        setLanguageState(nextLang);
        stateRef.current.language = nextLang;
      } else if (event.key === STORAGE_KEYS.TIMEZONE && event.newValue) {
        setTimezoneState(event.newValue);
        stateRef.current.timezone = event.newValue;
      } else if (event.key === STORAGE_KEYS.SAVED_IDS) {
        const next = parseJsonArray<string>(event.newValue);
        if (next !== null) {
          setSavedIds(next);
          stateRef.current.savedIds = next;
        }
      } else if (event.key === STORAGE_KEYS.LIKED_IDS) {
        const next = parseJsonArray<string>(event.newValue);
        if (next !== null) {
          setLikedIds(next);
          stateRef.current.likedIds = next;
        }
      } else if (event.key === STORAGE_KEYS.READ_IDS) {
        const next = parseJsonArray<string>(event.newValue);
        if (next !== null) {
          setReadIds(next);
          stateRef.current.readIds = next;
        }
      } else if (event.key === STORAGE_KEYS.UPDATED_AT && event.newValue) {
        const ts = Number(event.newValue);
        if (ts > lastAppliedUpdatedAtRef.current) {
          lastAppliedUpdatedAtRef.current = ts;
        }
      }
    };

    const handleFocusOrVisibility = () => {
      if (document.visibilityState === "visible") {
        void pullFromCloud(true);
      }
    };

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void pullFromCloud(true);
      }
    }, SYNC_POLL_INTERVAL_MS);

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocusOrVisibility);
    document.addEventListener("visibilitychange", handleFocusOrVisibility);

    return () => {
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
      window.clearInterval(pollInterval);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocusOrVisibility);
      document.removeEventListener("visibilitychange", handleFocusOrVisibility);
      if (channel) {
        channel.close();
        channelRef.current = null;
      }
    };
  }, [applyRemoteState, pullFromCloud, refreshInfraStatus]);

  const { currentTimeString, currentDateString } = useMemo(() => {
    try {
      const timeFmt = new Intl.DateTimeFormat(language, {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      const dateFmt = new Intl.DateTimeFormat(language, {
        timeZone: timezone,
        weekday: "short",
        month: "long",
        day: "numeric",
      });
      return {
        currentTimeString: timeFmt.format(now),
        currentDateString: dateFmt.format(now),
      };
    } catch {
      return {
        currentTimeString: now.toTimeString().slice(0, 8),
        currentDateString: now.toLocaleDateString(),
      };
    }
  }, [language, now, timezone]);

  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    stateRef.current.language = lang;
    safeSetItem(STORAGE_KEYS.LANGUAGE, lang);
    scheduleRealtimeSync();
  };

  const setLayoutMode = (mode: LayoutMode) => {
    setLayoutModeState(mode);
    safeSetItem(STORAGE_KEYS.LAYOUT_MODE, mode);
  };

  const toggleLayoutMode = () => {
    setLayoutMode(layoutMode === "mobile" ? "desktop" : "mobile");
  };

  const createArticle = (
    newArt: Omit<Article, "id" | "published" | "duration" | "readMinutes" | "likes" | "coverIndex">,
  ) => {
    const id = "article-" + Date.now();
    const count = stateRef.current.articles.length + 1;
    const coverIndex = String(count).padStart(2, "0");
    const readMinutes = Math.max(
      1,
      Math.ceil(newArt.sections.reduce((acc, s) => acc + s.paragraphs.join(" ").length, 0) / 300),
    );
    const article: Article = {
      ...newArt,
      id,
      coverIndex,
      duration: `${readMinutes} min`,
      readMinutes,
      likes: 0,
      published: t("justNow"),
    };
    const updated = [article, ...stateRef.current.articles];
    stateRef.current.articles = updated;
    setArticles(updated);
    safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    scheduleRealtimeSync();
    return id;
  };

  const updateArticle = (id: string, updates: Partial<Article>) => {
    const updated = stateRef.current.articles.map((a) => (a.id === id ? { ...a, ...updates } : a));
    stateRef.current.articles = updated;
    setArticles(updated);
    safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    scheduleRealtimeSync();
  };

  const deleteArticle = (id: string) => {
    const updated = stateRef.current.articles.filter((a) => a.id !== id);
    stateRef.current.articles = updated;
    setArticles(updated);
    safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));

    const updatedSaved = stateRef.current.savedIds.filter((i) => i !== id);
    stateRef.current.savedIds = updatedSaved;
    setSavedIds(updatedSaved);
    safeSetItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(updatedSaved));

    scheduleRealtimeSync();
  };

  const toggleSaved = (id: string) => {
    const current = stateRef.current.savedIds;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    stateRef.current.savedIds = next;
    setSavedIds(next);
    safeSetItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(next));
    scheduleRealtimeSync();
  };

  const toggleLiked = (id: string) => {
    const current = stateRef.current.likedIds;
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    stateRef.current.likedIds = next;
    setLikedIds(next);
    safeSetItem(STORAGE_KEYS.LIKED_IDS, JSON.stringify(next));
    scheduleRealtimeSync();
  };

  const markRead = (id: string) => {
    const current = stateRef.current.readIds;
    if (current.includes(id)) return;
    const next = [...current, id];
    stateRef.current.readIds = next;
    setReadIds(next);
    safeSetItem(STORAGE_KEYS.READ_IDS, JSON.stringify(next));
    scheduleRealtimeSync();
  };

  const saveDraft = (draftInput: Pick<BlogDraft, "title" | "body" | "topic" | "images">) => {
    const nextDraft: BlogDraft = {
      ...draftInput,
      savedAt: new Date().toLocaleTimeString(),
    };
    setDraft(nextDraft);
    setDraftSavedAt(t("justNow"));
    safeSetItem(STORAGE_KEYS.DRAFT, JSON.stringify(nextDraft));
  };

  const clearDraft = () => {
    setDraft(null);
    setDraftSavedAt(null);
    safeRemoveItem(STORAGE_KEYS.DRAFT);
  };

  const adminLogin = async (password: string): Promise<boolean> => {
    const trimmed = password.trim();
    if (!trimmed) return false;

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: trimmed }),
      });
      const ctype = res.headers.get("content-type") || "";
      if (ctype.includes("application/json")) {
        if (res.ok) {
          setIsAdmin(true);
          setAdminPassword(trimmed);
          stateRef.current.isAdmin = true;
          stateRef.current.adminPassword = trimmed;
          safeSetItem(STORAGE_KEYS.ADMIN_LOGGED_IN, "true");
          safeSetItem(STORAGE_KEYS.ADMIN_PASSWORD, trimmed);
          void pullFromCloud(true);
          return true;
        }
        return false;
      }
    } catch {
      // Static/offline host fallback below
    }

    if (trimmed === stateRef.current.adminPassword) {
      setIsAdmin(true);
      stateRef.current.isAdmin = true;
      safeSetItem(STORAGE_KEYS.ADMIN_LOGGED_IN, "true");
      return true;
    }
    return false;
  };

  const adminLogout = () => {
    setIsAdmin(false);
    stateRef.current.isAdmin = false;
    safeRemoveItem(STORAGE_KEYS.ADMIN_LOGGED_IN);
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
      hasPendingPushRef.current = false;
    }
  };

  const changeAdminPassword = async (
    newPassword: string,
  ): Promise<{ ok: boolean; message: string }> => {
    const trimmed = newPassword.trim();
    if (!trimmed) {
      return { ok: false, message: t("pwdEmptyMsg") };
    }
    const oldPassword = stateRef.current.adminPassword;
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": oldPassword,
        },
        body: JSON.stringify({ newPassword: trimmed }),
      });
      const ctype = res.headers.get("content-type") || "";
      if (ctype.includes("application/json")) {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            message: res.status === 401 ? t("syncAuthErrorMsg") : json.error || t("syncFailedMsg"),
          };
        }
      }
    } catch {
      // Static/offline fallback still updates local password
    }

    setAdminPassword(trimmed);
    stateRef.current.adminPassword = trimmed;
    safeSetItem(STORAGE_KEYS.ADMIN_PASSWORD, trimmed);
    return { ok: true, message: t("pwdUpdatedMsg") };
  };

  const setSiteName = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSiteNameState(trimmed);
    stateRef.current.siteName = trimmed;
    safeSetItem(STORAGE_KEYS.SITE_NAME, trimmed);
    scheduleRealtimeSync();
  };

  const setAdminName = (name: string, updateExistingArticles = false) => {
    const trimmed = name.trim();
    const prevEffectiveName = stateRef.current.adminName.trim() || t("authorPenName");
    setAdminNameState(trimmed);
    stateRef.current.adminName = trimmed;
    if (trimmed) {
      safeSetItem(STORAGE_KEYS.ADMIN_NAME, trimmed);
    } else {
      safeRemoveItem(STORAGE_KEYS.ADMIN_NAME);
    }

    if (updateExistingArticles && trimmed) {
      const nextInitial = trimmed.slice(0, 1);
      const updated = stateRef.current.articles.map((article) => {
        if (
          article.author.name === prevEffectiveName ||
          DEFAULT_AUTHOR_NAMES.has(article.author.name)
        ) {
          return {
            ...article,
            author: {
              ...article.author,
              name: trimmed,
              initials: nextInitial,
            },
          };
        }
        return article;
      });
      stateRef.current.articles = updated;
      setArticles(updated);
      safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
    }

    scheduleRealtimeSync();
  };

  const setUserAvatar = (avatar: string) => {
    setUserAvatarState(avatar);
    stateRef.current.userAvatar = avatar;
    if (avatar) {
      safeSetItem(STORAGE_KEYS.USER_AVATAR, avatar);
    } else {
      safeRemoveItem(STORAGE_KEYS.USER_AVATAR);
    }
    scheduleRealtimeSync();
  };

  const setCustomBackground = (bg: string | null) => {
    setCustomBackgroundState(bg);
    stateRef.current.customBackground = bg;
    if (bg) {
      safeSetItem(STORAGE_KEYS.CUSTOM_BACKGROUND, bg);
    } else {
      safeRemoveItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
    }
    scheduleRealtimeSync();
  };

  const setThemeId = (id: string) => {
    setThemeIdState(id);
    stateRef.current.themeId = id;
    safeSetItem(STORAGE_KEYS.THEME_ID, id);
    scheduleRealtimeSync();
  };

  const setTimezone = (zone: string) => {
    setTimezoneState(zone);
    stateRef.current.timezone = zone;
    safeSetItem(STORAGE_KEYS.TIMEZONE, zone);
    scheduleRealtimeSync();
  };

  const syncWithCloud = async (): Promise<boolean> => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
      hasPendingPushRef.current = false;
    }

    setSyncStatus("syncing");
    setSyncMessage(t("syncingMsg"));

    if (stateRef.current.isAdmin) {
      // Pull newer remote changes first if we didn't just edit locally
      const pulled = await pullFromCloud(true);
      if (pulled.ok && pulled.hasRemote && lastAppliedUpdatedAtRef.current > 0) {
        // Still push so any local edits are guaranteed persisted
        return pushSnapshotToCloud(false);
      }
      return pushSnapshotToCloud(false);
    }

    const res = await pullFromCloud(false);
    return res.ok;
  };

  const bindObjectStorage = async (
    input: ObjectStorageBindInput,
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch("/api/admin/storage-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": stateRef.current.adminPassword,
        },
        body: JSON.stringify(input),
      });
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return {
          ok: false,
          message: "当前为纯静态托管环境，请部署在 Docker / VPS / Node 全栈环境以使用在线存储桶探测与绑定",
        };
      }
      const json = await res.json();
      await refreshInfraStatus();
      return {
        ok: Boolean(res.ok && json.ok),
        message: json.message || json.error || "Storage probe completed",
      };
    } catch (err: unknown) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Network error",
      };
    }
  };

  const unbindObjectStorage = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch("/api/admin/storage-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": stateRef.current.adminPassword,
        },
        body: JSON.stringify({ clear: true }),
      });
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return { ok: false, message: "Static hosting does not support server config endpoints" };
      }
      const json = await res.json();
      await refreshInfraStatus();
      return { ok: Boolean(res.ok && json.ok), message: json.message || "Unbound" };
    } catch (err: unknown) {
      return { ok: false, message: err instanceof Error ? err.message : "Network error" };
    }
  };

  const bindDatabase = async (
    input: ExternalDatabaseBindInput,
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch("/api/admin/database-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": stateRef.current.adminPassword,
        },
        body: JSON.stringify(input),
      });
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return {
          ok: false,
          message: "当前为纯静态托管环境，请部署在 Docker / VPS / Node 全栈环境以使用在线数据库热绑定",
        };
      }
      const json = await res.json();
      await refreshInfraStatus();
      return {
        ok: Boolean(res.ok && json.ok),
        message: json.message || json.error || "Database probe completed",
      };
    } catch (err: unknown) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : "Network error",
      };
    }
  };

  const unbindDatabase = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch("/api/admin/database-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": stateRef.current.adminPassword,
        },
        body: JSON.stringify({ clear: true }),
      });
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return { ok: false, message: "Static hosting does not support server config endpoints" };
      }
      const json = await res.json();
      await refreshInfraStatus();
      return { ok: Boolean(res.ok && json.ok), message: json.message || "Unbound" };
    } catch (err: unknown) {
      return { ok: false, message: err instanceof Error ? err.message : "Network error" };
    }
  };

  const bindD1Database = async (input: D1BindInput): Promise<{ ok: boolean; message: string }> => {
    return bindDatabase({ provider: "d1", ...input });
  };

  const unbindD1Database = async (): Promise<{ ok: boolean; message: string }> => {
    return unbindDatabase();
  };

  const uploadImageAsset = async (dataUrl: string): Promise<string> => {
    const provider = infraStatus.bucket.provider;
    const isStaticOrOffline =
      provider === "Static SPA" || provider === "Offline" || infraStatus.database.provider === "Static SPA";

    // Always try server /api/upload (S3 bucket OR Node local .data/uploads/) when admin & backend reachable
    if (!stateRef.current.isAdmin || isStaticOrOffline) {
      return dataUrl;
    }
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": stateRef.current.adminPassword,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const ctype = res.headers.get("content-type") || "";
      if (res.ok && ctype.includes("application/json")) {
        const json = await res.json();
        if (json.ok && json.url) {
          return json.url as string;
        }
      }
    } catch {
      // Fallback to dataUrl when upload endpoint is unavailable
    }
    return dataUrl;
  };

  const value = useMemo<BlogStoreValue>(
    () => ({
      articles,
      getArticle: (id) => articles.find((article) => article.id === id),
      createArticle,
      updateArticle,
      deleteArticle,
      savedIds,
      likedIds,
      readIds,
      toggleSaved,
      toggleLiked,
      markRead,
      draft,
      isDraftLoaded,
      draftSavedAt,
      saveDraft,
      clearDraft,
      isAdmin,
      adminLogin,
      adminLogout,
      changeAdminPassword,
      siteName,
      setSiteName,
      adminName,
      displayAuthorName,
      setAdminName,
      userAvatar,
      setUserAvatar,
      customBackground,
      setCustomBackground,
      theme: currentTheme,
      setThemeId,
      language,
      isRtl,
      setLanguage,
      t,
      layoutMode,
      setLayoutMode,
      toggleLayoutMode,
      timezone,
      setTimezone,
      currentTimeString,
      currentDateString,
      syncStatus,
      syncMessage,
      lastSyncedAt,
      syncWithCloud,
      infraStatus,
      refreshInfraStatus,
      bindObjectStorage,
      unbindObjectStorage,
      bindDatabase,
      unbindDatabase,
      bindD1Database,
      unbindD1Database,
      uploadImageAsset,
    }),
    [
      articles,
      savedIds,
      likedIds,
      readIds,
      draft,
      isDraftLoaded,
      draftSavedAt,
      isAdmin,
      siteName,
      adminName,
      displayAuthorName,
      userAvatar,
      customBackground,
      currentTheme,
      language,
      isRtl,
      t,
      layoutMode,
      timezone,
      currentTimeString,
      currentDateString,
      syncStatus,
      syncMessage,
      lastSyncedAt,
      infraStatus,
      refreshInfraStatus,
    ],
  );

  return <BlogStoreContext.Provider value={value}>{children}</BlogStoreContext.Provider>;
}

export function useBlogStore() {
  const context = useContext(BlogStoreContext);
  if (!context) {
    throw new Error("useBlogStore must be used inside BlogProvider");
  }
  return context;
}
