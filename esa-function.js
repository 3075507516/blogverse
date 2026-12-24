/**
 * Aliyun ESA Pages / Edge Routine entry function.
 *
 * Uses pure Web Standard APIs (new Response + JSON.stringify) for maximum
 * compatibility across Aliyun ESA Edge Function & Pages runtimes.
 * Handles lightweight /api/* endpoints and delegates all static site & SPA
 * requests to env.Assets.fetch(request).
 */

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
}

function resolveEnv(arg2, arg3) {
  if (arg2 && arg2.Assets && typeof arg2.Assets.fetch === "function") {
    return arg2;
  }
  if (arg3 && arg3.Assets && typeof arg3.Assets.fetch === "function") {
    return arg3;
  }
  if (arg2 && (arg2.PASSWORD || arg2.ADMIN_PASSWORD || arg2.VITE_PASSWORD)) {
    return arg2;
  }
  if (arg3 && (arg3.PASSWORD || arg3.ADMIN_PASSWORD || arg3.VITE_PASSWORD)) {
    return arg3;
  }
  return arg2 || arg3 || {};
}

export default {
  async fetch(request, arg2, arg3) {
    const env = resolveEnv(arg2, arg3);
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = (request.method || "GET").toUpperCase();
    const expectedPassword =
      env.PASSWORD || env.ADMIN_PASSWORD || env.VITE_PASSWORD || "123456";

    if (pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        runtime: "aliyun-esa-pages",
        timestamp: Date.now(),
      });
    }

    if (pathname === "/api/status") {
      return jsonResponse({
        ok: true,
        runtime: "aliyun-esa-pages",
        timestamp: Date.now(),
        database: {
          configured: false,
          connected: false,
          provider: "Aliyun ESA Pages Local Mode",
          label:
            "Static edge mode (use Docker/Fly.io or Cloudflare Pages for server DB binding)",
        },
        bucket: {
          configured: false,
          connected: false,
          provider: "Not Bound",
          label:
            "Static edge mode (use Docker/Fly.io or Cloudflare Pages for S3/R2 binding)",
        },
      });
    }

    if (pathname === "/api/auth" && method === "POST") {
      try {
        const body = await request.json();
        if (body && body.password === expectedPassword) {
          return jsonResponse({ ok: true, message: "Authentication successful" });
        }
        return jsonResponse({ ok: false, error: "Invalid password" }, 401);
      } catch {
        return jsonResponse({ ok: false, error: "Invalid request body" }, 400);
      }
    }

    if (pathname === "/api/sync") {
      if (method === "GET") {
        return jsonResponse({
          ok: true,
          source: "local",
          articles: null,
          config: null,
          updatedAt: 0,
        });
      }
      if (method === "POST") {
        const authHeader = request.headers.get("x-admin-password") || "";
        if (authHeader !== expectedPassword) {
          return jsonResponse(
            { ok: false, error: "Unauthorized: Invalid password" },
            401,
          );
        }
        const ts = Date.now();
        return jsonResponse({
          ok: true,
          syncedTo: "local",
          timestamp: ts,
          updatedAt: ts,
        });
      }
    }

    if (pathname.startsWith("/api/")) {
      return jsonResponse(
        {
          ok: false,
          error:
            "This API endpoint requires the Node.js/Docker server or Cloudflare Pages Functions runtime.",
        },
        501,
      );
    }

    if (env && env.Assets && typeof env.Assets.fetch === "function") {
      return env.Assets.fetch(request);
    }

    return new Response(
      "BlogVerse assets are not built yet. Run `npm run build` to generate ./dist.",
      {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      },
    );
  },
};
