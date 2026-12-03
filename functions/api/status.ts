interface CFEnv {
  DB?: {
    prepare: (sql: string) => {
      all: () => Promise<{ results?: unknown[] }>;
    };
  };
  KV?: {
    get: (key: string) => Promise<string | null>;
  };
  BUCKET?: {
    list: (opts?: { limit?: number }) => Promise<{ objects?: unknown[] }>;
  };
}

export async function onRequestGet(context: { env: CFEnv }): Promise<Response> {
  const { env } = context;

  let databaseStatus: {
    configured: boolean;
    connected: boolean;
    provider: string;
    label: string;
    latencyMs?: number;
  };

  if (env.DB) {
    const start = Date.now();
    try {
      await env.DB.prepare("SELECT 1 AS ok").all();
      const latencyMs = Date.now() - start;
      databaseStatus = {
        configured: true,
        connected: true,
        provider: "Cloudflare D1 (Pages Binding)",
        label: `D1 DB binding connected (${latencyMs}ms)`,
        latencyMs,
      };
    } catch (err: unknown) {
      databaseStatus = {
        configured: true,
        connected: false,
        provider: "Cloudflare D1",
        label: err instanceof Error ? err.message : "D1 probe failed",
      };
    }
  } else if (env.KV) {
    const start = Date.now();
    try {
      await env.KV.get("blog:articles");
      const latencyMs = Date.now() - start;
      databaseStatus = {
        configured: true,
        connected: true,
        provider: "Cloudflare KV (Pages Binding)",
        label: `KV binding connected (${latencyMs}ms)`,
        latencyMs,
      };
    } catch (err: unknown) {
      databaseStatus = {
        configured: true,
        connected: false,
        provider: "Cloudflare KV",
        label: err instanceof Error ? err.message : "KV probe failed",
      };
    }
  } else {
    databaseStatus = {
      configured: false,
      connected: false,
      provider: "Pages Local Mode",
      label: "Bind D1 (DB) or KV in Cloudflare Pages Settings -> Functions",
    };
  }

  let bucketStatus: {
    configured: boolean;
    connected: boolean;
    provider: string;
    label: string;
    latencyMs?: number;
  };

  if (env.BUCKET) {
    const start = Date.now();
    try {
      await env.BUCKET.list({ limit: 1 });
      const latencyMs = Date.now() - start;
      bucketStatus = {
        configured: true,
        connected: true,
        provider: "Cloudflare R2 (Pages Binding)",
        label: `R2 BUCKET binding connected (${latencyMs}ms)`,
        latencyMs,
      };
    } catch (err: unknown) {
      bucketStatus = {
        configured: true,
        connected: false,
        provider: "Cloudflare R2",
        label: err instanceof Error ? err.message : "R2 probe failed",
      };
    }
  } else {
    bucketStatus = {
      configured: false,
      connected: false,
      provider: "Not Bound",
      label: "Bind R2 (BUCKET) in Cloudflare Pages Settings -> Functions",
    };
  }

  return Response.json({
    ok: true,
    runtime: "cloudflare-pages",
    timestamp: Date.now(),
    database: databaseStatus,
    bucket: bucketStatus,
  });
}
