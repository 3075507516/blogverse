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

export interface PersistedBackendConfig {
  objectStorage?: ObjectStorageConfig | null;
  d1Database?: D1DatabaseConfig | null;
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

// Pure-Node PKZIP builder (no native deps)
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

    // Local File Header (30 bytes + name)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    // Central Directory Header (46 bytes + name)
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
