import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";

import {
  collectDirectoryEntries,
  createZipBuffer,
  type DatabaseProviderType,
  type D1DatabaseConfig,
  ensureD1Tables,
  ensureExternalDatabaseTables,
  type ExternalDatabaseConfig,
  getDatabaseMaskedSummary,
  getDatabaseProviderDisplayName,
  type ObjectStorageConfig,
  type PersistedBackendConfig,
  resolveEffectiveDatabaseConfig,
  s3Request,
  syncReadFromExternalDatabase,
  syncWriteToExternalDatabase,
  testExternalDatabaseConnection,
  testObjectStorageConnection,
} from "./server-lib.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, ".data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const CONFIG_FILE = path.join(DATA_DIR, "backend-config.json");
const SYNC_FILE = path.join(DATA_DIR, "sync-state.json");

function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function loadBackendConfig(): PersistedBackendConfig {
  ensureDataDirs();
  let fileCfg: PersistedBackendConfig = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as PersistedBackendConfig;
    }
  } catch {
    fileCfg = {};
  }

  // Fallback to environment variables if not overridden in runtime config
  if (!fileCfg.objectStorage && process.env.S3_ENDPOINT && process.env.S3_BUCKET) {
    fileCfg.objectStorage = {
      provider: "ENV Object Storage",
      endpoint: process.env.S3_ENDPOINT,
      bucket: process.env.S3_BUCKET,
      region: process.env.S3_REGION || "auto",
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL || "",
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    };
  }

  if (!fileCfg.database && !fileCfg.d1Database) {
    if (
      process.env.CF_ACCOUNT_ID &&
      process.env.CF_D1_DATABASE_ID &&
      process.env.CF_API_TOKEN
    ) {
      fileCfg.database = {
        provider: "d1",
        accountId: process.env.CF_ACCOUNT_ID,
        databaseId: process.env.CF_D1_DATABASE_ID,
        apiToken: process.env.CF_API_TOKEN,
      };
    } else if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
      fileCfg.database = {
        provider: "supabase",
        supabaseUrl: process.env.SUPABASE_URL,
        supabaseKey: process.env.SUPABASE_KEY,
      };
    } else if (process.env.DATABASE_URL && process.env.DATABASE_URL.includes("neon.tech")) {
      fileCfg.database = {
        provider: "neon",
        connectionString: process.env.DATABASE_URL,
      };
    } else if (process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN) {
      fileCfg.database = {
        provider: "turso",
        tursoUrl: process.env.TURSO_DATABASE_URL,
        tursoToken: process.env.TURSO_AUTH_TOKEN,
      };
    } else if (process.env.TIDB_HOST && process.env.TIDB_USER && process.env.TIDB_PASSWORD) {
      fileCfg.database = {
        provider: "tidb",
        host: process.env.TIDB_HOST,
        username: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        database: process.env.TIDB_DATABASE || "test",
      };
    } else if (process.env.PLANETSCALE_HOST && process.env.PLANETSCALE_USER && process.env.PLANETSCALE_PASSWORD) {
      fileCfg.database = {
        provider: "planetscale",
        host: process.env.PLANETSCALE_HOST,
        username: process.env.PLANETSCALE_USER,
        password: process.env.PLANETSCALE_PASSWORD,
      };
    }
  }

  return fileCfg;
}

function saveBackendConfig(cfg: PersistedBackendConfig): void {
  ensureDataDirs();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf8");
}

function loadSyncState(): {
  articles: unknown[] | null;
  config: Record<string, unknown> | null;
  updatedAt: number;
} {
  ensureDataDirs();
  try {
    if (fs.existsSync(SYNC_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SYNC_FILE, "utf8")) as {
        articles?: unknown[];
        config?: Record<string, unknown>;
        updatedAt?: number;
      };
      const cfg =
        parsed.config && typeof parsed.config === "object" ? parsed.config : null;
      const ts =
        typeof parsed.updatedAt === "number"
          ? parsed.updatedAt
          : typeof cfg?.updatedAt === "number"
            ? cfg.updatedAt
            : 0;
      return {
        articles: Array.isArray(parsed.articles) ? parsed.articles : null,
        config: cfg,
        updatedAt: ts,
      };
    }
  } catch {
    // ignore corrupt sync file
  }
  return { articles: null, config: null, updatedAt: 0 };
}

function saveSyncState(
  articles: unknown[] | null,
  config: Record<string, unknown> | null,
  updatedAt: number,
): void {
  ensureDataDirs();
  fs.writeFileSync(
    SYNC_FILE,
    JSON.stringify({ articles, config, updatedAt }, null, 2),
    "utf8",
  );
}

let backendConfig = loadBackendConfig();
let adminPassword =
  backendConfig.adminPassword ||
  process.env.PASSWORD ||
  process.env.ADMIN_PASSWORD ||
  process.env.VITE_PASSWORD ||
  "123456";

const initialSync = loadSyncState();
let syncedArticles: unknown[] | null = initialSync.articles;
let syncedConfig: Record<string, unknown> | null = initialSync.config;
let syncedUpdatedAt: number = initialSync.updatedAt;
const uploadedImages = new Map<string, { mimeType: string; buffer: Buffer }>();

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === "production";
  const port = parseInt(process.env.PORT || "3000", 10);

  app.use(express.json({ limit: "30mb" }));
  app.use(express.urlencoded({ limit: "30mb", extended: true }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // Real live probe for External Database and Object Storage Bucket status lights
  app.get("/api/status", async (_req, res) => {
    const dbCfg = resolveEffectiveDatabaseConfig(backendConfig);
    const s3Cfg = backendConfig.objectStorage;

    let databaseStatus: {
      configured: boolean;
      connected: boolean;
      provider: string;
      providerId?: DatabaseProviderType;
      label: string;
      latencyMs?: number;
      databaseIdMasked?: string;
    };

    if (dbCfg) {
      const probe = await testExternalDatabaseConnection(dbCfg);
      databaseStatus = {
        configured: true,
        connected: probe.connected,
        provider: getDatabaseProviderDisplayName(dbCfg.provider),
        providerId: dbCfg.provider,
        label: probe.message,
        latencyMs: probe.latencyMs,
        databaseIdMasked: getDatabaseMaskedSummary(dbCfg),
      };
    } else {
      databaseStatus = {
        configured: false,
        connected: false,
        provider: "Local Storage",
        label: "No external database bound",
      };
    }

    let bucketStatus: {
      configured: boolean;
      connected: boolean;
      provider: string;
      bucketName?: string;
      endpoint?: string;
      publicBaseUrl?: string;
      label: string;
      latencyMs?: number;
    };

    if (s3Cfg && s3Cfg.endpoint && s3Cfg.bucket && s3Cfg.accessKeyId && s3Cfg.secretAccessKey) {
      const probe = await testObjectStorageConnection(s3Cfg);
      bucketStatus = {
        configured: true,
        connected: probe.connected,
        provider: s3Cfg.provider || "S3 Compatible",
        bucketName: s3Cfg.bucket,
        endpoint: s3Cfg.endpoint,
        publicBaseUrl: s3Cfg.publicBaseUrl || "",
        label: probe.message,
        latencyMs: probe.latencyMs,
      };
    } else {
      bucketStatus = {
        configured: false,
        connected: false,
        provider: "Not Bound",
        label: "No object storage bucket bound",
      };
    }

    res.json({
      ok: true,
      timestamp: Date.now(),
      database: databaseStatus,
      bucket: bucketStatus,
    });
  });

  // Admin auth
  app.post("/api/auth", (req, res) => {
    const { password } = (req.body ?? {}) as { password?: string };
    if (password === adminPassword) {
      res.json({ ok: true, message: "Authentication successful" });
      return;
    }
    res.status(401).json({ ok: false, error: "Invalid password" });
  });

  app.post("/api/auth/password", (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized" });
      return;
    }
    const { newPassword } = (req.body ?? {}) as { newPassword?: string };
    if (!newPassword || !newPassword.trim()) {
      res.status(400).json({ ok: false, error: "Invalid password" });
      return;
    }
    adminPassword = newPassword.trim();
    backendConfig = { ...backendConfig, adminPassword };
    saveBackendConfig(backendConfig);
    res.json({ ok: true });
  });

  // Bind / test / clear Object Storage Bucket (S3 / R2 / COS / OSS)
  app.post("/api/admin/storage-config", async (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized: Invalid admin password" });
      return;
    }

    const body = (req.body ?? {}) as Partial<ObjectStorageConfig> & { clear?: boolean };
    if (body.clear) {
      backendConfig = { ...backendConfig, objectStorage: null };
      saveBackendConfig(backendConfig);
      res.json({ ok: true, connected: false, message: "Object storage unbound" });
      return;
    }

    if (!body.endpoint || !body.bucket || !body.accessKeyId || !body.secretAccessKey) {
      res.status(400).json({ ok: false, error: "Missing endpoint, bucket, accessKeyId, or secretAccessKey" });
      return;
    }

    const candidate: ObjectStorageConfig = {
      provider: body.provider || "S3 Compatible",
      endpoint: body.endpoint.trim(),
      bucket: body.bucket.trim(),
      region: (body.region || "auto").trim(),
      accessKeyId: body.accessKeyId.trim(),
      secretAccessKey: body.secretAccessKey.trim(),
      publicBaseUrl: body.publicBaseUrl?.trim() || "",
      forcePathStyle: Boolean(body.forcePathStyle),
    };

    const probe = await testObjectStorageConnection(candidate);
    if (!probe.connected) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: probe.message,
      });
      return;
    }

    backendConfig = { ...backendConfig, objectStorage: candidate };
    saveBackendConfig(backendConfig);

    res.json({
      ok: true,
      connected: true,
      latencyMs: probe.latencyMs,
      message: probe.message,
    });
  });

  // Bind / test / clear External Database (D1 / Supabase / Neon / Turso / TiDB Serverless / PlanetScale)
  app.post("/api/admin/database-config", async (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized: Invalid admin password" });
      return;
    }

    const body = (req.body ?? {}) as Partial<ExternalDatabaseConfig> & { clear?: boolean };
    if (body.clear) {
      backendConfig = { ...backendConfig, database: null, d1Database: null };
      saveBackendConfig(backendConfig);
      res.json({ ok: true, connected: false, message: "External database unbound" });
      return;
    }

    const provider = body.provider;
    if (!provider || !["d1", "supabase", "neon", "turso", "tidb", "planetscale"].includes(provider)) {
      res.status(400).json({ ok: false, error: "Invalid database provider" });
      return;
    }

    const candidate: ExternalDatabaseConfig = { provider };

    if (provider === "d1") {
      if (!body.accountId?.trim() || !body.databaseId?.trim() || !body.apiToken?.trim()) {
        res.status(400).json({ ok: false, error: "Missing Account ID, Database ID, or API Token" });
        return;
      }
      candidate.accountId = body.accountId.trim();
      candidate.databaseId = body.databaseId.trim();
      candidate.apiToken = body.apiToken.trim();
    } else if (provider === "supabase") {
      if (!body.supabaseUrl?.trim() || !body.supabaseKey?.trim()) {
        res.status(400).json({ ok: false, error: "Missing Supabase Project URL or API Key" });
        return;
      }
      candidate.supabaseUrl = body.supabaseUrl.trim();
      candidate.supabaseKey = body.supabaseKey.trim();
    } else if (provider === "neon") {
      if (!body.connectionString?.trim()) {
        res.status(400).json({ ok: false, error: "Missing Neon PostgreSQL Connection String" });
        return;
      }
      candidate.connectionString = body.connectionString.trim();
    } else if (provider === "turso") {
      if (!body.tursoUrl?.trim() || !body.tursoToken?.trim()) {
        res.status(400).json({ ok: false, error: "Missing Turso Database URL or Auth Token" });
        return;
      }
      candidate.tursoUrl = body.tursoUrl.trim();
      candidate.tursoToken = body.tursoToken.trim();
    } else if (provider === "tidb" || provider === "planetscale") {
      if (!body.host?.trim() || !body.username?.trim() || !body.password?.trim()) {
        res.status(400).json({ ok: false, error: "Missing Host, Username, or Password" });
        return;
      }
      candidate.host = body.host.trim();
      candidate.username = body.username.trim();
      candidate.password = body.password.trim();
      if (body.database?.trim()) {
        candidate.database = body.database.trim();
      }
    }

    const probe = await testExternalDatabaseConnection(candidate);
    if (!probe.connected) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: probe.message,
      });
      return;
    }

    await ensureExternalDatabaseTables(candidate);
    backendConfig = {
      ...backendConfig,
      database: candidate,
      d1Database:
        provider === "d1"
          ? {
              accountId: candidate.accountId || "",
              databaseId: candidate.databaseId || "",
              apiToken: candidate.apiToken || "",
            }
          : null,
    };
    saveBackendConfig(backendConfig);

    res.json({
      ok: true,
      connected: true,
      latencyMs: probe.latencyMs,
      message: probe.message,
    });
  });

  // Backward-compatible D1 endpoint
  app.post("/api/admin/d1-config", async (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized: Invalid admin password" });
      return;
    }

    const body = (req.body ?? {}) as Partial<D1DatabaseConfig> & { clear?: boolean };
    if (body.clear) {
      backendConfig = { ...backendConfig, database: null, d1Database: null };
      saveBackendConfig(backendConfig);
      res.json({ ok: true, connected: false, message: "D1 database unbound" });
      return;
    }

    if (!body.accountId || !body.databaseId || !body.apiToken) {
      res.status(400).json({ ok: false, error: "Missing accountId, databaseId, or apiToken" });
      return;
    }

    const candidate: ExternalDatabaseConfig = {
      provider: "d1",
      accountId: body.accountId.trim(),
      databaseId: body.databaseId.trim(),
      apiToken: body.apiToken.trim(),
    };

    const probe = await testExternalDatabaseConnection(candidate);
    if (!probe.connected) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: probe.message,
      });
      return;
    }

    await ensureD1Tables({
      accountId: candidate.accountId || "",
      databaseId: candidate.databaseId || "",
      apiToken: candidate.apiToken || "",
    });
    backendConfig = {
      ...backendConfig,
      database: candidate,
      d1Database: {
        accountId: candidate.accountId || "",
        databaseId: candidate.databaseId || "",
        apiToken: candidate.apiToken || "",
      },
    };
    saveBackendConfig(backendConfig);

    res.json({
      ok: true,
      connected: true,
      latencyMs: probe.latencyMs,
      message: probe.message,
    });
  });

  // Sync GET (prefers bound External Database, falls back to persisted local .data/sync-state.json)
  app.get("/api/sync", async (_req, res) => {
    const dbCfg = resolveEffectiveDatabaseConfig(backendConfig);
    if (dbCfg) {
      try {
        const result = await syncReadFromExternalDatabase(dbCfg);
        if (result.ok) {
          const remoteCfg =
            result.config && typeof result.config === "object"
              ? result.config
              : syncedConfig;
          const remoteUpdatedAt =
            typeof remoteCfg?.updatedAt === "number"
              ? remoteCfg.updatedAt
              : syncedUpdatedAt;
          res.json({
            ok: true,
            source: result.source,
            articles: result.articles ?? syncedArticles,
            config: remoteCfg,
            updatedAt: remoteUpdatedAt,
          });
          return;
        }
      } catch {
        // Fallback to local persisted file
      }
    }

    res.json({
      ok: true,
      source: syncedArticles !== null || syncedConfig !== null ? "file" : "local",
      articles: syncedArticles,
      config: syncedConfig,
      updatedAt: syncedUpdatedAt,
    });
  });

  // Sync POST
  app.post("/api/sync", async (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized: Invalid password" });
      return;
    }

    const payload = (req.body ?? {}) as {
      articles?: unknown[];
      config?: Record<string, unknown>;
      updatedAt?: number;
    };

    const nowTs =
      typeof payload.updatedAt === "number" && Number.isFinite(payload.updatedAt)
        ? Math.max(payload.updatedAt, syncedUpdatedAt + 1)
        : Date.now();

    if (Array.isArray(payload.articles)) {
      syncedArticles = payload.articles;
    }
    if (payload.config && typeof payload.config === "object") {
      syncedConfig = { ...(syncedConfig ?? {}), ...payload.config, updatedAt: nowTs };
    } else if (syncedConfig) {
      syncedConfig = { ...syncedConfig, updatedAt: nowTs };
    } else {
      syncedConfig = { updatedAt: nowTs };
    }
    syncedUpdatedAt = nowTs;
    saveSyncState(syncedArticles, syncedConfig, syncedUpdatedAt);

    const dbCfg = resolveEffectiveDatabaseConfig(backendConfig);
    if (dbCfg) {
      try {
        const result = await syncWriteToExternalDatabase(dbCfg, {
          articles: payload.articles,
          config: syncedConfig ?? undefined,
        });
        if (result.ok) {
          res.json({
            ok: true,
            syncedTo: result.syncedTo,
            timestamp: result.timestamp,
            updatedAt: syncedUpdatedAt,
          });
          return;
        }
      } catch {
        // fallback below
      }
    }

    res.json({
      ok: true,
      syncedTo: "server-disk",
      timestamp: nowTs,
      updatedAt: syncedUpdatedAt,
    });
  });

  // Image Upload POST (uploads to bound S3/R2/COS/OSS bucket if configured, otherwise disk + memory)
  app.post("/api/upload", async (req, res) => {
    const authHeader = req.header("x-admin-password") || "";
    if (authHeader !== adminPassword) {
      res.status(401).json({ ok: false, error: "Unauthorized: Invalid password" });
      return;
    }

    const { dataUrl } = (req.body ?? {}) as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
      res.status(400).json({ ok: false, error: "Invalid dataUrl format" });
      return;
    }

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      res.status(400).json({ ok: false, error: "Unable to parse base64 data" });
      return;
    }

    const mimeType = match[1].toLowerCase().trim();
    if (!mimeType.startsWith("image/") || mimeType === "image/svg+xml") {
      res.status(400).json({ ok: false, error: "Only raster image uploads are allowed" });
      return;
    }
    const buffer = Buffer.from(match[2], "base64");
    const rawExt = mimeType.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
    const ext = rawExt === "jpeg" ? "jpg" : rawExt.slice(0, 8);
    const key = `uploads/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const s3Cfg = backendConfig.objectStorage;
    if (s3Cfg && s3Cfg.endpoint && s3Cfg.bucket && s3Cfg.accessKeyId && s3Cfg.secretAccessKey) {
      try {
        const putRes = await s3Request(s3Cfg, {
          method: "PUT",
          key,
          body: buffer,
          contentType: mimeType,
        });
        if (putRes.status >= 200 && putRes.status < 300) {
          const publicUrl = s3Cfg.publicBaseUrl
            ? `${s3Cfg.publicBaseUrl.replace(/\/+$/, "")}/${key}`
            : `/api/upload?key=${encodeURIComponent(key)}`;
          res.json({
            ok: true,
            storage: "bucket",
            key,
            url: publicUrl,
          });
          return;
        }
      } catch {
        // Fallback to local storage on transient error
      }
    }

    uploadedImages.set(key, { mimeType, buffer });
    ensureDataDirs();
    const fileName = key.replace(/^uploads\//, "");
    fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);
    fs.writeFileSync(path.join(UPLOADS_DIR, `${fileName}.mime`), mimeType, "utf8");

    res.json({
      ok: true,
      storage: "local",
      key,
      url: `/api/upload?key=${encodeURIComponent(key)}`,
    });
  });

  // Image Upload GET (serves from S3 bucket if bound or local disk/memory)
  app.get("/api/upload", async (req, res) => {
    const key = typeof req.query.key === "string" ? req.query.key : "";
    if (!key || key.includes("..")) {
      res.status(400).send("Invalid key");
      return;
    }

    const memEntry = uploadedImages.get(key);
    if (memEntry) {
      res.setHeader("Content-Type", memEntry.mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(memEntry.buffer);
      return;
    }

    const fileName = key.replace(/^uploads\//, "");
    const localFile = path.resolve(UPLOADS_DIR, path.basename(fileName));
    if (localFile.startsWith(UPLOADS_DIR) && fs.existsSync(localFile)) {
      const mimeFile = `${localFile}.mime`;
      const mimeType = fs.existsSync(mimeFile) ? fs.readFileSync(mimeFile, "utf8") : "image/png";
      res.setHeader("Content-Type", mimeType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(fs.readFileSync(localFile));
      return;
    }

    const s3Cfg = backendConfig.objectStorage;
    if (s3Cfg && s3Cfg.endpoint && s3Cfg.bucket && s3Cfg.accessKeyId && s3Cfg.secretAccessKey) {
      try {
        const getRes = await s3Request(s3Cfg, { method: "GET", key });
        if (getRes.status >= 200 && getRes.status < 300) {
          res.setHeader("Content-Type", getRes.headers.get("content-type") || "image/png");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.send(getRes.body);
          return;
        }
      } catch {
        // fall through
      }
    }

    res.status(404).send("Object not found");
  });

  // Generate & download ready-to-upload Static Pages ZIP (Cloudflare Pages / Tencent EdgeOne & COS / Aliyun ESA & OSS)
  app.get("/api/pages/bundle", async (_req, res) => {
    try {
      const distPath = path.resolve(__dirname, "dist");
      if (!fs.existsSync(path.join(distPath, "index.html"))) {
        const { build } = await import("vite");
        await build({ root: __dirname, logLevel: "silent" });
      }

      const entries = collectDirectoryEntries(distPath);
      const indexEntry = entries.find((e) => e.name === "index.html");
      if (!indexEntry) {
        res.status(500).json({ ok: false, error: "dist/index.html missing after build" });
        return;
      }

      if (!entries.some((e) => e.name === "404.html")) {
        entries.push({ name: "404.html", data: indexEntry.data });
      }
      if (!entries.some((e) => e.name === "_redirects")) {
        entries.push({ name: "_redirects", data: Buffer.from("/* /index.html 200\n", "utf8") });
      }
      entries.push({
        name: "PAGES_DEPLOY_README.txt",
        data: Buffer.from(
          [
            "BlogVerse Static Pages Deployment Package",
            "=========================================",
            "1. Cloudflare Pages: Upload this ZIP or extracted folder via Dashboard -> Workers & Pages -> Upload assets.",
            "2. Tencent Cloud EdgeOne / COS: Upload all extracted files to bucket root; set index.html and 404.html.",
            "3. Aliyun ESA / OSS: Upload all extracted files to bucket root; enable Static Pages (index.html / 404.html).",
          ].join("\n"),
          "utf8",
        ),
      });

      const zipBuffer = createZipBuffer(entries);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="blogverse-pages-dist.zip"');
      res.setHeader("Content-Length", String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to build Pages bundle",
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      const indexHtml = path.join(distPath, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build artifacts not found");
      }
    });
  }

  if (!isProd) {
    app.listen(port, "0.0.0.0", () => {
      console.log(`[blogverse] listening on http://0.0.0.0:${port}`);
    });
    return;
  }

  const bindHttpServer = (targetPort: number, isPrimary: boolean) => {
    const server = http.createServer(app);
    const explicitHost = process.env.HOST?.trim();

    const onListening = () => {
      console.log(
        `[blogverse] ${isPrimary ? "primary" : "fallback"} server listening on port ${targetPort}`,
      );
    };

    if (explicitHost) {
      server.on("error", (err) => {
        if (isPrimary) {
          console.error(`[blogverse] failed to bind ${explicitHost}:${targetPort}:`, err);
          process.exit(1);
        }
      });
      server.listen(targetPort, explicitHost, onListening);
      return;
    }

    let triedIpv4Fallback = false;
    server.on("error", (err: NodeJS.ErrnoException) => {
      if (!triedIpv4Fallback && (err.code === "EAFNOSUPPORT" || err.code === "EADDRNOTAVAIL")) {
        triedIpv4Fallback = true;
        server.listen(targetPort, "0.0.0.0", onListening);
        return;
      }
      if (isPrimary) {
        console.error(`[blogverse] failed to listen on port ${targetPort}:`, err);
        process.exit(1);
      }
    });

    server.listen(targetPort, onListening);
  };

  bindHttpServer(port, true);

  if (process.env.DISABLE_FALLBACK_PORT !== "true") {
    const fallbackPort = port === 8080 ? 3000 : 8080;
    if (fallbackPort !== port) {
      bindHttpServer(fallbackPort, false);
    }
  }
}

startServer().catch((err) => {
  console.error("[blogverse] server failed to start:", err);
  process.exit(1);
});
