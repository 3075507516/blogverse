interface D1Prepared {
  bind: (...args: unknown[]) => D1Prepared;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<unknown>;
}

interface CFEnv {
  PASSWORD?: string;
  ADMIN_PASSWORD?: string;
  VITE_PASSWORD?: string;
  DB?: {
    prepare: (sql: string) => D1Prepared;
  };
  KV?: {
    get: (key: string) => Promise<string | null>;
    put: (key: string, value: string) => Promise<void>;
  };
}

async function ensureTables(db: NonNullable<CFEnv["DB"]>): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS articles (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        topic TEXT NOT NULL,
        excerpt TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS site_config (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    )
    .run();
}

export async function onRequestGet(context: { env: CFEnv }): Promise<Response> {
  const { env } = context;

  if (env.DB) {
    try {
      await ensureTables(env.DB);
      const artRes = await env.DB.prepare(
        "SELECT data_json FROM articles ORDER BY updated_at DESC",
      ).all<{ data_json: string }>();
      const cfgRes = await env.DB.prepare(
        "SELECT key, value_json FROM site_config",
      ).all<{ key: string; value_json: string }>();

      const articles = (artRes.results ?? [])
        .map((r) => {
          try {
            return JSON.parse(r.data_json) as unknown;
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const config: Record<string, unknown> = {};
      for (const row of cfgRes.results ?? []) {
        try {
          config[row.key] = JSON.parse(row.value_json);
        } catch {
          config[row.key] = row.value_json;
        }
      }

      return Response.json({
        ok: true,
        source: "d1",
        articles: articles.length > 0 ? articles : null,
        config: Object.keys(config).length > 0 ? config : null,
        updatedAt: typeof config.updatedAt === "number" ? config.updatedAt : 0,
      });
    } catch {
      // fall through to KV
    }
  }

  if (env.KV) {
    try {
      const [rawArticles, rawConfig] = await Promise.all([
        env.KV.get("blog:articles"),
        env.KV.get("blog:config"),
      ]);
      const parsedConfig = rawConfig ? (JSON.parse(rawConfig) as Record<string, unknown>) : null;
      return Response.json({
        ok: true,
        source: "kv",
        articles: rawArticles ? JSON.parse(rawArticles) : null,
        config: parsedConfig,
        updatedAt: typeof parsedConfig?.updatedAt === "number" ? parsedConfig.updatedAt : 0,
      });
    } catch {
      // fall through
    }
  }

  return Response.json({
    ok: true,
    source: "local",
    articles: null,
    config: null,
  });
}

export async function onRequestPost(context: {
  request: Request;
  env: CFEnv;
}): Promise<Response> {
  const { request, env } = context;
  const expected = env.PASSWORD || env.ADMIN_PASSWORD || env.VITE_PASSWORD || "123456";
  const authHeader = request.headers.get("x-admin-password") || "";
  if (authHeader !== expected) {
    return Response.json({ ok: false, error: "Unauthorized: Invalid password" }, { status: 401 });
  }

  const payload = (await request.json()) as {
    articles?: unknown[];
    config?: Record<string, unknown>;
    updatedAt?: number;
  };
  const nowTs =
    typeof payload.updatedAt === "number" && Number.isFinite(payload.updatedAt)
      ? payload.updatedAt
      : Date.now();
  const nextConfig =
    payload.config && typeof payload.config === "object"
      ? { ...payload.config, updatedAt: nowTs }
      : { updatedAt: nowTs };

  if (env.DB) {
    await ensureTables(env.DB);
    if (Array.isArray(payload.articles)) {
      await env.DB.prepare("DELETE FROM articles").run();
      for (const raw of payload.articles) {
        const art = raw as { id?: string; title?: string; topic?: string; excerpt?: string };
        if (art?.id) {
          await env.DB.prepare(
            "INSERT OR REPLACE INTO articles (id, title, topic, excerpt, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
          )
            .bind(
              String(art.id),
              String(art.title || ""),
              String(art.topic || "生活"),
              String(art.excerpt || ""),
              JSON.stringify(art),
              nowTs,
            )
            .run();
        }
      }
    }
    for (const [k, v] of Object.entries(nextConfig)) {
      await env.DB.prepare(
        "INSERT OR REPLACE INTO site_config (key, value_json, updated_at) VALUES (?, ?, ?)",
      )
        .bind(k, JSON.stringify(v ?? null), nowTs)
        .run();
    }
    return Response.json({ ok: true, syncedTo: "d1", timestamp: nowTs, updatedAt: nowTs });
  }

  if (env.KV) {
    if (Array.isArray(payload.articles)) {
      await env.KV.put("blog:articles", JSON.stringify(payload.articles));
    }
    await env.KV.put("blog:config", JSON.stringify(nextConfig));
    return Response.json({ ok: true, syncedTo: "kv", timestamp: nowTs, updatedAt: nowTs });
  }

  return Response.json({
    ok: true,
    syncedTo: "local",
    timestamp: Date.now(),
  });
}
