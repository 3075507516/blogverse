import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";

export interface ObjectStorageConfig {
  provider: string;
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  forcePathStyle?: boolean;
}

export interface D1DatabaseConfig {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

export type DatabaseProviderType =
  | "d1"
  | "supabase"
  | "neon"
  | "turso"
  | "tidb"
  | "planetscale";

export interface ExternalDatabaseConfig {
  provider: DatabaseProviderType;
  // Cloudflare D1
  accountId?: string;
  databaseId?: string;
  apiToken?: string;
  // Supabase (PostgREST HTTPS API)
  supabaseUrl?: string;
  supabaseKey?: string;
  // Neon (Serverless HTTP SQL)
  connectionString?: string;
  // Turso (libSQL Hrana v2 HTTP)
  tursoUrl?: string;
  tursoToken?: string;
  // TiDB Serverless / PlanetScale (HTTP SQL)
  host?: string;
  username?: string;
  password?: string;
  database?: string;
}

export interface PersistedBackendConfig {
  objectStorage?: ObjectStorageConfig | null;
  d1Database?: D1DatabaseConfig | null;
  database?: ExternalDatabaseConfig | null;
  adminPassword?: string;
}

export function resolveEffectiveDatabaseConfig(
  cfg: PersistedBackendConfig,
): ExternalDatabaseConfig | null {
  if (cfg.database && cfg.database.provider) {
    return cfg.database;
  }
  if (cfg.d1Database && cfg.d1Database.accountId && cfg.d1Database.databaseId && cfg.d1Database.apiToken) {
    return {
      provider: "d1",
      accountId: cfg.d1Database.accountId,
      databaseId: cfg.d1Database.databaseId,
      apiToken: cfg.d1Database.apiToken,
    };
  }
  return null;
}

export function getDatabaseProviderDisplayName(provider: DatabaseProviderType): string {
  switch (provider) {
    case "d1":
      return "Cloudflare D1";
    case "supabase":
      return "Supabase";
    case "neon":
      return "Neon";
    case "turso":
      return "Turso";
    case "tidb":
      return "TiDB Serverless";
    case "planetscale":
      return "PlanetScale";
    default:
      return "External DB";
  }
}

export function getDatabaseMaskedSummary(cfg: ExternalDatabaseConfig): string {
  switch (cfg.provider) {
    case "d1": {
      const id = cfg.databaseId || "";
      return id.length > 10 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
    }
    case "supabase":
      return (cfg.supabaseUrl || "").replace(/^https?:\/\//i, "").split("/")[0] || "supabase.co";
    case "neon": {
      try {
        const u = new URL((cfg.connectionString || "").trim());
        return `${u.hostname}${u.pathname}`;
      } catch {
        return "neon.tech";
      }
    }
    case "turso":
      return (cfg.tursoUrl || "").replace(/^(libsql|https?):\/\//i, "").split("/")[0] || "turso.io";
    case "tidb":
    case "planetscale":
      return `${(cfg.host || "").replace(/^https?:\/\//i, "").split("/")[0]}${cfg.database ? `/${cfg.database}` : ""}`;
    default:
      return "";
  }
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodeS3PathSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function normalizeEndpoint(rawEndpoint: string): URL {
  const trimmed = rawEndpoint.trim().replace(/\/+$/, "");
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return new URL(withProto);
}

export interface S3RequestOptions {
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  key?: string;
  query?: Record<string, string>;
  body?: Buffer;
  contentType?: string;
}

export async function s3Request(
  config: ObjectStorageConfig,
  options: S3RequestOptions,
): Promise<{ status: number; body: Buffer; headers: Headers }> {
  const baseUrl = normalizeEndpoint(config.endpoint);
  const bucket = config.bucket.trim();
  const region = (config.region || "auto").trim();
  const key = (options.key || "").replace(/^\/+/, "");
  const forcePathStyle = Boolean(config.forcePathStyle);

  let host = baseUrl.host;
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const pathSegments: string[] = [];

  if (basePath && basePath !== "/") {
    for (const seg of basePath.split("/").filter(Boolean)) {
      pathSegments.push(encodeS3PathSegment(seg));
    }
  }

  if (forcePathStyle || baseUrl.hostname.includes("r2.cloudflarestorage.com")) {
    pathSegments.push(encodeS3PathSegment(bucket));
  } else {
    host = `${bucket}.${baseUrl.host}`;
  }

  if (key) {
    for (const seg of key.split("/").filter(Boolean)) {
      pathSegments.push(encodeS3PathSegment(seg));
    }
  }

  const canonicalUri = `/${pathSegments.join("/")}`;

  const queryEntries = Object.entries(options.query ?? {}).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeS3PathSegment(k)}=${encodeS3PathSegment(v)}`)
    .join("&");

  const payload = options.body ?? Buffer.alloc(0);
  const payloadHash = sha256Hex(payload);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (options.contentType) {
    headersToSign["content-type"] = options.contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersToSign[k].trim()}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    options.method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const targetUrl = `${baseUrl.protocol}//${host}${canonicalUri}${canonicalQueryString ? `?${canonicalQueryString}` : ""}`;

  const fetchHeaders: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (options.contentType) {
    fetchHeaders["Content-Type"] = options.contentType;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(targetUrl, {
      method: options.method,
      headers: fetchHeaders,
      body: options.method === "PUT" ? new Uint8Array(payload) : undefined,
      signal: controller.signal,
    });
    const arrayBuffer = await response.arrayBuffer();
    return {
      status: response.status,
      body: Buffer.from(arrayBuffer),
      headers: response.headers,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testObjectStorageConnection(
  config: ObjectStorageConfig,
): Promise<{ connected: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  try {
    const res = await s3Request(config, {
      method: "GET",
      query: { "list-type": "2", "max-keys": "1" },
    });
    const latencyMs = Date.now() - start;
    if (res.status >= 200 && res.status < 300) {
      return {
        connected: true,
        latencyMs,
        message: `${config.provider || "S3"} (${config.bucket}) connected (${latencyMs}ms)`,
      };
    }
    const errText = res.body.toString("utf8").slice(0, 180);
    return {
      connected: false,
      latencyMs,
      message: `HTTP ${res.status}: ${errText || "Bucket probe rejected"}`,
    };
  } catch (err: unknown) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : "Storage connection failed",
    };
  }
}

// ============================================================================
// 1. Cloudflare D1 HTTP API
// ============================================================================
export async function d1Query<T = Record<string, unknown>>(
  config: D1DatabaseConfig,
  sql: string,
  params: unknown[] = [],
): Promise<{ ok: boolean; results: T[]; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId.trim())}/d1/database/${encodeURIComponent(config.databaseId.trim())}/query`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiToken.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
      signal: controller.signal,
    });
    const json = (await response.json()) as {
      success?: boolean;
      errors?: { message?: string }[];
      result?: { results?: T[] }[];
    };
    if (!response.ok || !json.success) {
      const msg = json.errors?.[0]?.message || `HTTP ${response.status}`;
      return { ok: false, results: [], error: msg };
    }
    const rows = json.result?.[0]?.results ?? [];
    return { ok: true, results: rows };
  } catch (err: unknown) {
    return {
      ok: false,
      results: [],
      error: err instanceof Error ? err.message : "D1 query failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testD1Connection(
  config: D1DatabaseConfig,
): Promise<{ connected: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  const res = await d1Query(config, "SELECT 1 AS ok");
  const latencyMs = Date.now() - start;
  if (res.ok) {
    return {
      connected: true,
      latencyMs,
      message: `Cloudflare D1 connected (${latencyMs}ms)`,
    };
  }
  return {
    connected: false,
    latencyMs,
    message: res.error || "D1 connection failed",
  };
}

export async function ensureD1Tables(config: D1DatabaseConfig): Promise<void> {
  await d1Query(
    config,
    `CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
  await d1Query(
    config,
    `CREATE TABLE IF NOT EXISTS site_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  );
}

// ============================================================================
// 2. Turso (libSQL Hrana v2 HTTP Pipeline)
// ============================================================================
function normalizeTursoEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  const httpsUrl = trimmed.replace(/^libsql:\/\//i, "https://");
  const withProto = /^https?:\/\//i.test(httpsUrl) ? httpsUrl : `https://${httpsUrl}`;
  return `${withProto}/v2/pipeline`;
}

async function tursoPipeline(
  config: ExternalDatabaseConfig,
  sql: string,
  args: (string | number)[] = [],
): Promise<{ ok: boolean; rows: Record<string, unknown>[]; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const endpoint = normalizeTursoEndpoint(config.tursoUrl || "");
    const mappedArgs = args.map((v) =>
      typeof v === "number"
        ? { type: "integer", value: String(Math.trunc(v)) }
        : { type: "text", value: String(v) },
    );
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${(config.tursoToken || "").trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          { type: "execute", stmt: { sql, args: mappedArgs } },
          { type: "close" },
        ],
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: {
      results?: {
        type?: string;
        error?: { message?: string };
        response?: {
          result?: {
            cols?: { name: string }[];
            rows?: { type: string; value?: string | null }[][];
          };
        };
      }[];
      error?: string;
    } = {};
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, rows: [], error: `HTTP ${res.status}: ${text.slice(0, 140)}` };
    }
    if (!res.ok) {
      return { ok: false, rows: [], error: json.error || `HTTP ${res.status}` };
    }
    const first = json.results?.[0];
    if (!first || first.type === "error") {
      return { ok: false, rows: [], error: first?.error?.message || "Turso execute error" };
    }
    const cols = first.response?.result?.cols ?? [];
    const rawRows = first.response?.result?.rows ?? [];
    const rows = rawRows.map((cells) => {
      const obj: Record<string, unknown> = {};
      cols.forEach((col, idx) => {
        const cell = cells[idx];
        obj[col.name] = cell?.type === "null" ? null : (cell?.value ?? null);
      });
      return obj;
    });
    return { ok: true, rows };
  } catch (err: unknown) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : "Turso connection failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 3. Neon Serverless Postgres HTTP SQL (/sql)
// ============================================================================
async function neonSql(
  config: ExternalDatabaseConfig,
  query: string,
  params: unknown[] = [],
): Promise<{ ok: boolean; rows: Record<string, unknown>[]; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const conn = (config.connectionString || "").trim();
    const parsed = new URL(conn);
    const endpoint = `https://${parsed.hostname}/sql`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Neon-Connection-String": conn,
      },
      body: JSON.stringify({ query, params }),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: { rows?: Record<string, unknown>[]; message?: string; error?: string } = {};
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, rows: [], error: `HTTP ${res.status}: ${text.slice(0, 140)}` };
    }
    if (!res.ok) {
      return { ok: false, rows: [], error: json.message || json.error || `HTTP ${res.status}` };
    }
    return { ok: true, rows: Array.isArray(json.rows) ? json.rows : [] };
  } catch (err: unknown) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : "Neon HTTP SQL failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 4. TiDB Serverless HTTP SQL (/v1beta/sql) & 5. PlanetScale HTTP RPC
// ============================================================================
function escapeMySqlValue(val: string | number): string {
  if (typeof val === "number") return String(Math.trunc(val));
  const escaped = val
    .replace(/\\/g, "\\\\")
    .replace(/\0/g, "\\0")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"');
  return `'${escaped}'`;
}

async function tidbSql(
  config: ExternalDatabaseConfig,
  query: string,
): Promise<{ ok: boolean; rows: Record<string, unknown>[]; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    let rawHost = (config.host || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (!rawHost.startsWith("http-")) {
      rawHost = `http-${rawHost}`;
    }
    const endpoint = `https://${rawHost}/v1beta/sql`;
    const auth = Buffer.from(`${(config.username || "").trim()}:${config.password || ""}`).toString("base64");
    const headers: Record<string, string> = {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    };
    if (config.database?.trim()) {
      headers["TiDB-Database"] = config.database.trim();
    }
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ query }),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: {
      types?: { name: string }[];
      rows?: unknown[][];
      message?: string;
      error?: string;
    } = {};
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, rows: [], error: `HTTP ${res.status}: ${text.slice(0, 140)}` };
    }
    if (!res.ok) {
      return { ok: false, rows: [], error: json.message || json.error || `HTTP ${res.status}` };
    }
    const types = json.types ?? [];
    const rawRows = json.rows ?? [];
    const rows = rawRows.map((cells) => {
      const obj: Record<string, unknown> = {};
      types.forEach((t, idx) => {
        obj[t.name] = cells[idx] ?? null;
      });
      return obj;
    });
    return { ok: true, rows };
  } catch (err: unknown) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : "TiDB Serverless query failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function planetscaleQuery(
  config: ExternalDatabaseConfig,
  query: string,
): Promise<{ ok: boolean; rows: Record<string, unknown>[]; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const rawHost = (config.host || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    const auth = Buffer.from(`${(config.username || "").trim()}:${config.password || ""}`).toString("base64");
    const headers = {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    };

    const sessRes = await fetch(`https://${rawHost}/psdb.v1alpha1.Database/CreateSession`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    const sessText = await sessRes.text();
    let sessJson: { session?: unknown; message?: string; error?: string } = {};
    try {
      sessJson = JSON.parse(sessText);
    } catch {
      return { ok: false, rows: [], error: `HTTP ${sessRes.status}: ${sessText.slice(0, 140)}` };
    }
    if (!sessRes.ok || !sessJson.session) {
      return {
        ok: false,
        rows: [],
        error: sessJson.message || sessJson.error || `PlanetScale session failed (HTTP ${sessRes.status})`,
      };
    }

    const execRes = await fetch(`https://${rawHost}/psdb.v1alpha1.Database/Execute`, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, session: sessJson.session }),
      signal: controller.signal,
    });
    const execText = await execRes.text();
    let execJson: {
      error?: { message?: string };
      message?: string;
      result?: {
        fields?: { name: string }[];
        rows?: { lengths?: string[]; values?: string }[];
      };
    } = {};
    try {
      execJson = JSON.parse(execText);
    } catch {
      return { ok: false, rows: [], error: `HTTP ${execRes.status}: ${execText.slice(0, 140)}` };
    }
    if (!execRes.ok || execJson.error) {
      return {
        ok: false,
        rows: [],
        error: execJson.error?.message || execJson.message || `HTTP ${execRes.status}`,
      };
    }

    const fields = execJson.result?.fields ?? [];
    const rawRows = execJson.result?.rows ?? [];
    const rows = rawRows.map((row) => {
      const obj: Record<string, unknown> = {};
      const buf = row.values ? Buffer.from(row.values, "base64") : Buffer.alloc(0);
      let offset = 0;
      fields.forEach((field, idx) => {
        const len = Number(row.lengths?.[idx] ?? -1);
        if (len < 0) {
          obj[field.name] = null;
        } else {
          obj[field.name] = buf.subarray(offset, offset + len).toString("utf8");
          offset += len;
        }
      });
      return obj;
    });
    return { ok: true, rows };
  } catch (err: unknown) {
    return {
      ok: false,
      rows: [],
      error: err instanceof Error ? err.message : "PlanetScale query failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 6. Supabase PostgREST HTTPS API
// ============================================================================
function normalizeSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

async function supabaseFetch(
  config: ExternalDatabaseConfig,
  pathSuffix: string,
  init: RequestInit = {},
): Promise<{ status: number; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const baseUrl = normalizeSupabaseUrl(config.supabaseUrl || "");
    const key = (config.supabaseKey || "").trim();
    const res = await fetch(`${baseUrl}${pathSuffix}`, {
      ...init,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    return { status: res.status, text };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// Unified External Database Probe, Init, Sync Read & Sync Write
// ============================================================================
export async function testExternalDatabaseConnection(
  config: ExternalDatabaseConfig,
): Promise<{ connected: boolean; latencyMs: number; message: string }> {
  const start = Date.now();
  const label = getDatabaseProviderDisplayName(config.provider);

  try {
    if (config.provider === "d1") {
      return await testD1Connection({
        accountId: config.accountId || "",
        databaseId: config.databaseId || "",
        apiToken: config.apiToken || "",
      });
    }

    if (config.provider === "turso") {
      const res = await tursoPipeline(config, "SELECT 1 AS ok");
      const latencyMs = Date.now() - start;
      return res.ok
        ? { connected: true, latencyMs, message: `Turso connected (${latencyMs}ms)` }
        : { connected: false, latencyMs, message: res.error || "Turso connection failed" };
    }

    if (config.provider === "neon") {
      const res = await neonSql(config, "SELECT 1 AS ok");
      const latencyMs = Date.now() - start;
      return res.ok
        ? { connected: true, latencyMs, message: `Neon PostgreSQL connected (${latencyMs}ms)` }
        : { connected: false, latencyMs, message: res.error || "Neon connection failed" };
    }

    if (config.provider === "tidb") {
      const res = await tidbSql(config, "SELECT 1 AS ok");
      const latencyMs = Date.now() - start;
      return res.ok
        ? { connected: true, latencyMs, message: `TiDB Serverless connected (${latencyMs}ms)` }
        : { connected: false, latencyMs, message: res.error || "TiDB connection failed" };
    }

    if (config.provider === "planetscale") {
      const res = await planetscaleQuery(config, "SELECT 1 AS ok");
      const latencyMs = Date.now() - start;
      return res.ok
        ? { connected: true, latencyMs, message: `PlanetScale connected (${latencyMs}ms)` }
        : { connected: false, latencyMs, message: res.error || "PlanetScale connection failed" };
    }

    if (config.provider === "supabase") {
      const tableCheck = await supabaseFetch(config, "/rest/v1/blogverse_articles?select=id&limit=1");
      const latencyMs = Date.now() - start;
      if (tableCheck.status >= 200 && tableCheck.status < 300) {
        return { connected: true, latencyMs, message: `Supabase connected (${latencyMs}ms)` };
      }
      // Check if URL + Key itself is valid even if tables aren't created yet
      if (tableCheck.status === 404 || tableCheck.text.includes("PGRST205") || tableCheck.text.includes("does not exist")) {
        const rootCheck = await supabaseFetch(config, "/rest/v1/");
        if (rootCheck.status >= 200 && rootCheck.status < 300) {
          return {
            connected: false,
            latencyMs: Date.now() - start,
            message: "Supabase URL/Key verified, please run the 2-table init SQL in Supabase SQL Editor first",
          };
        }
      }
      return {
        connected: false,
        latencyMs,
        message: `Supabase HTTP ${tableCheck.status}: ${tableCheck.text.slice(0, 140)}`,
      };
    }

    return { connected: false, latencyMs: Date.now() - start, message: `Unsupported provider: ${label}` };
  } catch (err: unknown) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : `${label} connection failed`,
    };
  }
}

export async function ensureExternalDatabaseTables(config: ExternalDatabaseConfig): Promise<void> {
  if (config.provider === "d1") {
    await ensureD1Tables({
      accountId: config.accountId || "",
      databaseId: config.databaseId || "",
      apiToken: config.apiToken || "",
    });
    return;
  }

  if (config.provider === "turso") {
    await tursoPipeline(
      config,
      `CREATE TABLE IF NOT EXISTS articles (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        topic TEXT NOT NULL,
        excerpt TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    );
    await tursoPipeline(
      config,
      `CREATE TABLE IF NOT EXISTS site_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    );
    return;
  }

  if (config.provider === "neon") {
    await neonSql(
      config,
      `CREATE TABLE IF NOT EXISTS articles (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        topic TEXT NOT NULL,
        excerpt TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
    await neonSql(
      config,
      `CREATE TABLE IF NOT EXISTS site_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
    return;
  }

  if (config.provider === "tidb") {
    await tidbSql(
      config,
      `CREATE TABLE IF NOT EXISTS articles (
        id VARCHAR(191) PRIMARY KEY,
        title TEXT NOT NULL,
        topic VARCHAR(128) NOT NULL,
        excerpt TEXT NOT NULL,
        data_json LONGTEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
    await tidbSql(
      config,
      `CREATE TABLE IF NOT EXISTS site_config (
        \`key\` VARCHAR(191) PRIMARY KEY,
        value_json LONGTEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
    return;
  }

  if (config.provider === "planetscale") {
    await planetscaleQuery(
      config,
      `CREATE TABLE IF NOT EXISTS articles (
        id VARCHAR(191) PRIMARY KEY,
        title TEXT NOT NULL,
        topic VARCHAR(128) NOT NULL,
        excerpt TEXT NOT NULL,
        data_json LONGTEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
    await planetscaleQuery(
      config,
      `CREATE TABLE IF NOT EXISTS site_config (
        \`key\` VARCHAR(191) PRIMARY KEY,
        value_json LONGTEXT NOT NULL,
        updated_at BIGINT NOT NULL
      )`,
    );
  }
}

export async function syncReadFromExternalDatabase(
  config: ExternalDatabaseConfig,
): Promise<{
  ok: boolean;
  source: DatabaseProviderType;
  articles: unknown[] | null;
  config: Record<string, unknown> | null;
}> {
  const parseArticleRows = (rows: Record<string, unknown>[]) =>
    rows
      .map((r) => {
        try {
          return typeof r.data_json === "string" ? JSON.parse(r.data_json) : null;
        } catch {
          return null;
        }
      })
      .filter(Boolean);

  const parseConfigRows = (rows: Record<string, unknown>[]) => {
    const out: Record<string, unknown> = {};
    for (const row of rows) {
      const k = String(row.key || "");
      if (!k) continue;
      try {
        out[k] = typeof row.value_json === "string" ? JSON.parse(row.value_json) : row.value_json;
      } catch {
        out[k] = row.value_json;
      }
    }
    return out;
  };

  if (config.provider === "d1") {
    const d1Cfg: D1DatabaseConfig = {
      accountId: config.accountId || "",
      databaseId: config.databaseId || "",
      apiToken: config.apiToken || "",
    };
    await ensureD1Tables(d1Cfg);
    const artRes = await d1Query<Record<string, unknown>>(
      d1Cfg,
      "SELECT data_json FROM articles ORDER BY updated_at DESC",
    );
    const cfgRes = await d1Query<Record<string, unknown>>(
      d1Cfg,
      "SELECT key, value_json FROM site_config",
    );
    if (!artRes.ok || !cfgRes.ok) {
      return { ok: false, source: "d1", articles: null, config: null };
    }
    const articles = parseArticleRows(artRes.results);
    const siteCfg = parseConfigRows(cfgRes.results);
    return {
      ok: true,
      source: "d1",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  if (config.provider === "turso") {
    await ensureExternalDatabaseTables(config);
    const artRes = await tursoPipeline(config, "SELECT data_json FROM articles ORDER BY updated_at DESC");
    const cfgRes = await tursoPipeline(config, "SELECT key, value_json FROM site_config");
    if (!artRes.ok || !cfgRes.ok) {
      return { ok: false, source: "turso", articles: null, config: null };
    }
    const articles = parseArticleRows(artRes.rows);
    const siteCfg = parseConfigRows(cfgRes.rows);
    return {
      ok: true,
      source: "turso",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  if (config.provider === "neon") {
    await ensureExternalDatabaseTables(config);
    const artRes = await neonSql(config, "SELECT data_json FROM articles ORDER BY updated_at DESC");
    const cfgRes = await neonSql(config, "SELECT key, value_json FROM site_config");
    if (!artRes.ok || !cfgRes.ok) {
      return { ok: false, source: "neon", articles: null, config: null };
    }
    const articles = parseArticleRows(artRes.rows);
    const siteCfg = parseConfigRows(cfgRes.rows);
    return {
      ok: true,
      source: "neon",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  if (config.provider === "tidb") {
    await ensureExternalDatabaseTables(config);
    const artRes = await tidbSql(config, "SELECT data_json FROM articles ORDER BY updated_at DESC");
    const cfgRes = await tidbSql(config, "SELECT `key`, value_json FROM site_config");
    if (!artRes.ok || !cfgRes.ok) {
      return { ok: false, source: "tidb", articles: null, config: null };
    }
    const articles = parseArticleRows(artRes.rows);
    const siteCfg = parseConfigRows(cfgRes.rows);
    return {
      ok: true,
      source: "tidb",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  if (config.provider === "planetscale") {
    await ensureExternalDatabaseTables(config);
    const artRes = await planetscaleQuery(config, "SELECT data_json FROM articles ORDER BY updated_at DESC");
    const cfgRes = await planetscaleQuery(config, "SELECT `key`, value_json FROM site_config");
    if (!artRes.ok || !cfgRes.ok) {
      return { ok: false, source: "planetscale", articles: null, config: null };
    }
    const articles = parseArticleRows(artRes.rows);
    const siteCfg = parseConfigRows(cfgRes.rows);
    return {
      ok: true,
      source: "planetscale",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  if (config.provider === "supabase") {
    const artRes = await supabaseFetch(config, "/rest/v1/blogverse_articles?select=data_json&order=updated_at.desc");
    const cfgRes = await supabaseFetch(config, "/rest/v1/blogverse_config?select=key,value_json");
    if (artRes.status >= 400 || cfgRes.status >= 400) {
      return { ok: false, source: "supabase", articles: null, config: null };
    }
    const artRows = JSON.parse(artRes.text) as Record<string, unknown>[];
    const cfgRows = JSON.parse(cfgRes.text) as Record<string, unknown>[];
    const articles = parseArticleRows(artRows);
    const siteCfg = parseConfigRows(cfgRows);
    return {
      ok: true,
      source: "supabase",
      articles: articles.length > 0 ? articles : null,
      config: Object.keys(siteCfg).length > 0 ? siteCfg : null,
    };
  }

  return { ok: false, source: config.provider, articles: null, config: null };
}

export async function syncWriteToExternalDatabase(
  config: ExternalDatabaseConfig,
  payload: { articles?: unknown[]; config?: Record<string, unknown> },
): Promise<{ ok: boolean; syncedTo: DatabaseProviderType; timestamp: number }> {
  const nowTs = Date.now();
  const articles = Array.isArray(payload.articles) ? payload.articles : null;
  const siteCfg = payload.config && typeof payload.config === "object" ? payload.config : null;

  if (config.provider === "d1") {
    const d1Cfg: D1DatabaseConfig = {
      accountId: config.accountId || "",
      databaseId: config.databaseId || "",
      apiToken: config.apiToken || "",
    };
    await ensureD1Tables(d1Cfg);
    if (articles) {
      await d1Query(d1Cfg, "DELETE FROM articles");
      for (const raw of articles) {
        const art = raw as { id?: string; title?: string; topic?: string; excerpt?: string };
        if (art?.id) {
          await d1Query(
            d1Cfg,
            "INSERT OR REPLACE INTO articles (id, title, topic, excerpt, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            [String(art.id), String(art.title || ""), String(art.topic || "生活"), String(art.excerpt || ""), JSON.stringify(art), nowTs],
          );
        }
      }
    }
    if (siteCfg) {
      for (const [k, v] of Object.entries(siteCfg)) {
        await d1Query(
          d1Cfg,
          "INSERT OR REPLACE INTO site_config (key, value_json, updated_at) VALUES (?, ?, ?)",
          [k, JSON.stringify(v ?? null), nowTs],
        );
      }
    }
    return { ok: true, syncedTo: "d1", timestamp: nowTs };
  }

  if (config.provider === "turso") {
    await ensureExternalDatabaseTables(config);
    if (articles) {
      await tursoPipeline(config, "DELETE FROM articles");
      for (const raw of articles) {
        const art = raw as { id?: string; title?: string; topic?: string; excerpt?: string };
        if (art?.id) {
          await tursoPipeline(
            config,
            "INSERT OR REPLACE INTO articles (id, title, topic, excerpt, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            [String(art.id), String(art.title || ""), String(art.topic || "生活"), String(art.excerpt || ""), JSON.stringify(art), nowTs],
          );
        }
      }
    }
    if (siteCfg) {
      for (const [k, v] of Object.entries(siteCfg)) {
        await tursoPipeline(
          config,
          "INSERT OR REPLACE INTO site_config (key, value_json, updated_at) VALUES (?, ?, ?)",
          [k, JSON.stringify(v ?? null), nowTs],
        );
      }
    }
    return { ok: true, syncedTo: "turso", timestamp: nowTs };
  }

  if (config.provider === "neon") {
    await ensureExternalDatabaseTables(config);
    if (articles) {
      await neonSql(config, "DELETE FROM articles");
      for (const raw of articles) {
        const art = raw as { id?: string; title?: string; topic?: string; excerpt?: string };
        if (art?.id) {
          await neonSql(
            config,
            `INSERT INTO articles (id, title, topic, excerpt, data_json, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (id) DO UPDATE SET
               title = EXCLUDED.title,
               topic = EXCLUDED.topic,
               excerpt = EXCLUDED.excerpt,
               data_json = EXCLUDED.data_json,
               updated_at = EXCLUDED.updated_at`,
            [String(art.id), String(art.title || ""), String(art.topic || "生活"), String(art.excerpt || ""), JSON.stringify(art), nowTs],
          );
        }
      }
    }
    if (siteCfg) {
      for (const [k, v] of Object.entries(siteCfg)) {
        await neonSql(
          config,
          `INSERT INTO site_config (key, value_json, updated_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (key) DO UPDATE SET
             value_json = EXCLUDED.value_json,
             updated_at = EXCLUDED.updated_at`,
          [k, JSON.stringify(v ?? null), nowTs],
        );
      }
    }
    return { ok: true, syncedTo: "neon", timestamp: nowTs };
  }

  if (config.provider === "tidb" || config.provider === "planetscale") {
    const runQuery = config.provider === "tidb"
      ? (q: string) => tidbSql(config, q)
      : (q: string) => planetscaleQuery(config, q);

    await ensureExternalDatabaseTables(config);
    if (articles) {
      await runQuery("DELETE FROM articles");
      for (const raw of articles) {
        const art = raw as { id?: string; title?: string; topic?: string; excerpt?: string };
        if (art?.id) {
          await runQuery(
            `INSERT INTO articles (id, title, topic, excerpt, data_json, updated_at)
             VALUES (${escapeMySqlValue(String(art.id))}, ${escapeMySqlValue(String(art.title || ""))}, ${escapeMySqlValue(String(art.topic || "生活"))}, ${escapeMySqlValue(String(art.excerpt || ""))}, ${escapeMySqlValue(JSON.stringify(art))}, ${escapeMySqlValue(nowTs)})
             ON DUPLICATE KEY UPDATE
               title = VALUES(title),
               topic = VALUES(topic),
               excerpt = VALUES(excerpt),
               data_json = VALUES(data_json),
               updated_at = VALUES(updated_at)`,
          );
        }
      }
    }
    if (siteCfg) {
      for (const [k, v] of Object.entries(siteCfg)) {
        await runQuery(
          `INSERT INTO site_config (\`key\`, value_json, updated_at)
           VALUES (${escapeMySqlValue(k)}, ${escapeMySqlValue(JSON.stringify(v ?? null))}, ${escapeMySqlValue(nowTs)})
           ON DUPLICATE KEY UPDATE
             value_json = VALUES(value_json),
             updated_at = VALUES(updated_at)`,
        );
      }
    }
    return { ok: true, syncedTo: config.provider, timestamp: nowTs };
  }

  if (config.provider === "supabase") {
    if (articles) {
      await supabaseFetch(config, "/rest/v1/blogverse_articles?id=neq.__none__", { method: "DELETE" });
      const rows = articles
        .map((raw) => raw as { id?: string; title?: string; topic?: string; excerpt?: string })
        .filter((art) => Boolean(art?.id))
        .map((art) => ({
          id: String(art.id),
          title: String(art.title || ""),
          topic: String(art.topic || "生活"),
          excerpt: String(art.excerpt || ""),
          data_json: JSON.stringify(art),
          updated_at: nowTs,
        }));
      if (rows.length > 0) {
        await supabaseFetch(config, "/rest/v1/blogverse_articles", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify(rows),
        });
      }
    }
    if (siteCfg) {
      const cfgRows = Object.entries(siteCfg).map(([k, v]) => ({
        key: k,
        value_json: JSON.stringify(v ?? null),
        updated_at: nowTs,
      }));
      if (cfgRows.length > 0) {
        await supabaseFetch(config, "/rest/v1/blogverse_config", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify(cfgRows),
        });
      }
    }
    return { ok: true, syncedTo: "supabase", timestamp: nowTs };
  }

  return { ok: false, syncedTo: config.provider, timestamp: nowTs };
}

// ============================================================================
// Pure-Node PKZIP builder (no native deps)
// ============================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Buffer;
}

export function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, "/").replace(/^\/+/, "");
    const nameBuf = Buffer.from(cleanName, "utf8");
    const uncompressed = entry.data;
    const crc = crc32(uncompressed);

    const deflated = zlib.deflateRawSync(uncompressed);
    const useDeflate = deflated.length < uncompressed.length;
    const compressed = useDeflate ? deflated : uncompressed;
    const method = useDeflate ? 8 : 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuffer = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralBuffer, eocd]);
}

export function collectDirectoryEntries(
  rootDir: string,
  prefix = "",
): ZipEntryInput[] {
  const entries: ZipEntryInput[] = [];
  if (!fs.existsSync(rootDir)) return entries;
  const items = fs.readdirSync(rootDir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(rootDir, item.name);
    const relPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      entries.push(...collectDirectoryEntries(fullPath, relPath));
    } else if (item.isFile()) {
      entries.push({ name: relPath, data: fs.readFileSync(fullPath) });
    }
  }
  return entries;
}
