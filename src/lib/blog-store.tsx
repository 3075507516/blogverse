import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

const STORAGE_KEYS = {
  ARTICLES: "blogverse/articles_v2",
  SAVED_IDS: "blogverse/saved_ids_v2",
  LIKED_IDS: "blogverse/liked_ids_v2",
  READ_IDS: "blogverse/read_ids_v2",
  DRAFT: "blogverse/local_draft_v2",
  ADMIN_LOGGED_IN: "blogverse/admin_logged_in_v2",
  ADMIN_PASSWORD: "blogverse/admin_password_v2",
  SITE_NAME: "blogverse/site_name_v2",
  USER_AVATAR: "blogverse/user_avatar_v2",
  CUSTOM_BACKGROUND: "blogverse/custom_background_v2",
  THEME_ID: "blogverse/theme_id_v2",
  TIMEZONE: "blogverse/timezone_v2",
  LANGUAGE: "blogverse/language_v2",
  LAYOUT_MODE: "blogverse/layout_mode_v2",
};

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
  adminLogin: (password: string) => boolean;
  adminLogout: () => void;
  changeAdminPassword: (newPassword: string) => void;

  siteName: string;
  setSiteName: (name: string) => void;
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
  const [userAvatar, setUserAvatarState] = useState("");
  const [customBackground, setCustomBackgroundState] = useState<string | null>(null);
  const [themeId, setThemeIdState] = useState<string>("xuan-paper");
  const [language, setLanguageState] = useState<SupportedLanguage>("zh-CN");
  const [layoutMode, setLayoutModeState] = useState<LayoutMode>(() => getInitialLayoutMode());
  const [timezone, setTimezoneState] = useState<string>("Asia/Shanghai");

  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "success" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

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

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const refreshInfraStatus = useCallback(async () => {
    setInfraStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch("/api/status");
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

  useEffect(() => {
    try {
      const savedArticles = safeGetItem(STORAGE_KEYS.ARTICLES);
      const savedSIds = safeGetItem(STORAGE_KEYS.SAVED_IDS);
      const savedLIds = safeGetItem(STORAGE_KEYS.LIKED_IDS);
      const savedRIds = safeGetItem(STORAGE_KEYS.READ_IDS);
      const storedDraft = safeGetItem(STORAGE_KEYS.DRAFT);
      const storedAdminLogged = safeGetItem(STORAGE_KEYS.ADMIN_LOGGED_IN);
      const storedAdminPwd = safeGetItem(STORAGE_KEYS.ADMIN_PASSWORD);
      const storedSiteName = safeGetItem(STORAGE_KEYS.SITE_NAME);
      const storedAvatar = safeGetItem(STORAGE_KEYS.USER_AVATAR);
      const storedBg = safeGetItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
      const storedThemeId = safeGetItem(STORAGE_KEYS.THEME_ID);
      const storedTz = safeGetItem(STORAGE_KEYS.TIMEZONE);
      const storedLang = safeGetItem(STORAGE_KEYS.LANGUAGE);

      if (savedArticles) {
        try {
          const parsed = JSON.parse(savedArticles);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setArticles(parsed);
          }
        } catch {
          // ignore
        }
      }
      if (savedSIds) {
        try {
          setSavedIds(JSON.parse(savedSIds));
        } catch {
          // ignore
        }
      }
      if (savedLIds) {
        try {
          setLikedIds(JSON.parse(savedLIds));
        } catch {
          // ignore
        }
      }
      if (savedRIds) {
        try {
          setReadIds(JSON.parse(savedRIds));
        } catch {
          // ignore
        }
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
      }
      if (storedAdminPwd) {
        setAdminPassword(storedAdminPwd);
      }
      if (storedSiteName) {
        setSiteNameState(storedSiteName);
      }
      if (storedAvatar) {
        setUserAvatarState(storedAvatar);
      }
      if (storedBg) {
        setCustomBackgroundState(storedBg);
      }
      if (storedThemeId) {
        setThemeIdState(storedThemeId);
      }
      if (storedTz) {
        setTimezoneState(storedTz);
      }
      if (storedLang && SUPPORTED_LANGUAGE_CODES.includes(storedLang as SupportedLanguage)) {
        setLanguageState(storedLang as SupportedLanguage);
      }
    } finally {
      setIsDraftLoaded(true);
    }

    void refreshInfraStatus();

    // Probe initial sync state from backend quietly
    void fetch("/api/sync")
      .then((r) =>
        r.ok && (r.headers.get("content-type") || "").includes("application/json")
          ? r.json()
          : null,
      )
      .then((json) => {
        if (
          json &&
          json.ok &&
          ["d1", "supabase", "neon", "turso", "tidb", "planetscale", "file", "kv"].includes(
            String(json.source),
          )
        ) {
          setSyncStatus("success");
        }
      })
      .catch(() => {});
  }, [refreshInfraStatus]);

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

  const currentTheme = useMemo(() => {
    return THEME_STYLES.find((item) => item.id === themeId) || THEME_STYLES[0];
  }, [themeId]);

  const isRtl = useMemo(() => {
    return Boolean(LANGUAGE_OPTIONS.find((l) => l.code === language)?.rtl);
  }, [language]);

  const t = useMemo(() => {
    const dict = TRANSLATIONS[language] || TRANSLATIONS["zh-CN"];
    return (key: string): string => dict[key] || TRANSLATIONS["en-US"][key] || TRANSLATIONS["zh-CN"][key] || key;
  }, [language]);

  const setLanguage = (lang: SupportedLanguage) => {
    setLanguageState(lang);
    safeSetItem(STORAGE_KEYS.LANGUAGE, lang);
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
    const count = articles.length + 1;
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
    setArticles((prev) => {
      const updated = [article, ...prev];
      safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
      return updated;
    });
    return id;
  };

  const updateArticle = (id: string, updates: Partial<Article>) => {
    setArticles((prev) => {
      const updated = prev.map((a) => (a.id === id ? { ...a, ...updates } : a));
      safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
      return updated;
    });
  };

  const deleteArticle = (id: string) => {
    setArticles((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(updated));
      return updated;
    });
    setSavedIds((prev) => {
      const updated = prev.filter((i) => i !== id);
      safeSetItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(updated));
      return updated;
    });
  };

  const toggleSaved = (id: string) => {
    setSavedIds((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      safeSetItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(next));
      return next;
    });
  };

  const toggleLiked = (id: string) => {
    setLikedIds((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      safeSetItem(STORAGE_KEYS.LIKED_IDS, JSON.stringify(next));
      return next;
    });
  };

  const markRead = (id: string) => {
    setReadIds((current) => {
      if (current.includes(id)) return current;
      const next = [...current, id];
      safeSetItem(STORAGE_KEYS.READ_IDS, JSON.stringify(next));
      return next;
    });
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

  const adminLogin = (password: string) => {
    if (password === adminPassword) {
      setIsAdmin(true);
      safeSetItem(STORAGE_KEYS.ADMIN_LOGGED_IN, "true");
      void fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      }).catch(() => {});
      return true;
    }
    return false;
  };

  const adminLogout = () => {
    setIsAdmin(false);
    safeRemoveItem(STORAGE_KEYS.ADMIN_LOGGED_IN);
  };

  const changeAdminPassword = (newPassword: string) => {
    const oldPassword = adminPassword;
    setAdminPassword(newPassword);
    safeSetItem(STORAGE_KEYS.ADMIN_PASSWORD, newPassword);
    void fetch("/api/auth/password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": oldPassword,
      },
      body: JSON.stringify({ newPassword }),
    }).catch(() => {});
  };

  const setSiteName = (name: string) => {
    setSiteNameState(name);
    safeSetItem(STORAGE_KEYS.SITE_NAME, name);
  };

  const setUserAvatar = (avatar: string) => {
    setUserAvatarState(avatar);
    safeSetItem(STORAGE_KEYS.USER_AVATAR, avatar);
  };

  const setCustomBackground = (bg: string | null) => {
    setCustomBackgroundState(bg);
    if (bg) {
      safeSetItem(STORAGE_KEYS.CUSTOM_BACKGROUND, bg);
    } else {
      safeRemoveItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
    }
  };

  const setThemeId = (id: string) => {
    setThemeIdState(id);
    safeSetItem(STORAGE_KEYS.THEME_ID, id);
  };

  const setTimezone = (zone: string) => {
    setTimezoneState(zone);
    safeSetItem(STORAGE_KEYS.TIMEZONE, zone);
  };

  const syncWithCloud = async (): Promise<boolean> => {
    setSyncStatus("syncing");
    setSyncMessage(t("syncingMsg"));
    try {
      const getRes = await fetch("/api/sync");
      const getType = getRes.headers.get("content-type") || "";
      if (!getRes.ok || !getType.includes("application/json")) {
        setSyncStatus("idle");
        setSyncMessage(t("syncLightLocal"));
        return false;
      }
      const getJson = await getRes.json();
      if (getJson.ok) {
        if (Array.isArray(getJson.articles) && getJson.articles.length > 0 && !isAdmin) {
          setArticles(getJson.articles);
          safeSetItem(STORAGE_KEYS.ARTICLES, JSON.stringify(getJson.articles));
        }
        if (getJson.config && !isAdmin) {
          if (getJson.config.siteName) {
            setSiteNameState(getJson.config.siteName);
            safeSetItem(STORAGE_KEYS.SITE_NAME, getJson.config.siteName);
          }
          if (getJson.config.userAvatar) {
            setUserAvatarState(getJson.config.userAvatar);
            safeSetItem(STORAGE_KEYS.USER_AVATAR, getJson.config.userAvatar);
          }
          if (getJson.config.customBackground !== undefined) {
            setCustomBackgroundState(getJson.config.customBackground);
            if (getJson.config.customBackground) {
              safeSetItem(STORAGE_KEYS.CUSTOM_BACKGROUND, getJson.config.customBackground);
            } else {
              safeRemoveItem(STORAGE_KEYS.CUSTOM_BACKGROUND);
            }
          }
          if (getJson.config.themeId) {
            setThemeIdState(getJson.config.themeId);
            safeSetItem(STORAGE_KEYS.THEME_ID, getJson.config.themeId);
          }
          if (
            getJson.config.language &&
            SUPPORTED_LANGUAGE_CODES.includes(getJson.config.language as SupportedLanguage)
          ) {
            setLanguageState(getJson.config.language);
            safeSetItem(STORAGE_KEYS.LANGUAGE, getJson.config.language);
          }
          if (getJson.config.timezone) {
            setTimezoneState(getJson.config.timezone);
            safeSetItem(STORAGE_KEYS.TIMEZONE, getJson.config.timezone);
          }
        }
      }

      if (isAdmin) {
        const postRes = await fetch("/api/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-password": adminPassword,
          },
          body: JSON.stringify({
            articles,
            config: {
              siteName,
              userAvatar,
              customBackground,
              themeId,
              language,
              timezone,
            },
          }),
        });

        if (postRes.ok) {
          const postJson = await postRes.json();
          if (postJson.ok) {
            setSyncStatus("success");
            setSyncMessage(`${t("syncSuccessMsg")} (${postJson.syncedTo})`);
            return true;
          }
        }
      }

      setSyncStatus("success");
      setSyncMessage(t("syncDoneMsg"));
      return true;
    } catch (err: unknown) {
      setSyncStatus("error");
      const message = err instanceof Error ? err.message : t("syncFailedMsg");
      setSyncMessage(message || t("syncFailedMsg"));
      return false;
    }
  };

  const bindObjectStorage = async (
    input: ObjectStorageBindInput,
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch("/api/admin/storage-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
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
          "x-admin-password": adminPassword,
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
          "x-admin-password": adminPassword,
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
          "x-admin-password": adminPassword,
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
    if (!isAdmin || !infraStatus.bucket.connected) {
      return dataUrl;
    }
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": adminPassword,
        },
        body: JSON.stringify({ dataUrl }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.ok && json.url) {
          return json.url as string;
        }
      }
    } catch {
      // Fallback to dataUrl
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
      adminPassword,
      siteName,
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
