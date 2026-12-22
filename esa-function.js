/**
 * Aliyun ESA Pages / Edge Routine entry function.
 *
 * Serves lightweight edge health/status/auth responses for /api/* routes
 * and delegates all static site & SPA requests to env.Assets.fetch(request).
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();
    const expectedPassword =
      (env && (env.PASSWORD || env.ADMIN_PASSWORD || env.VITE_PASSWORD)) ||
      "123456";

    if (pathname === "/api/health") {
      return Response.json({
        ok: true,
        runtime: "aliyun-esa-pages",
        timestamp: Date.now(),
      });
    }

    if (pathname === "/api/status") {
      return Response.json({
        ok: true,
        runtime: "aliyun-esa-pages",
        timestamp: Date.now(),
        database: {
          configured: false,
          connected: false,
          provider: "Aliyun ESA Pages Local Mode",
          label: "Static edge mode (use Docker/Fly.io or Cloudflare Pages for server DB binding)",
        },
        bucket: {
          configured: false,
          connected: false,
          provider: "Not Bound",
          label: "Static edge mode (use Docker/Fly.io or Cloudflare Pages for S3/R2 binding)",
        },
      });
    }

    if (pathname === "/api/auth" && method === "POST") {
      try {
        const body = await request.json();
        if (body && body.password === expectedPassword) {
          return Response.json({ ok: true, message: "Authentication successful" });
        }
        return Response.json(
          { ok: false, error: "Invalid password" },
          { status: 401 },
        );
      } catch {
        return Response.json(
          { ok: false, error: "Invalid request body" },
          { status: 400 },
        );
      }
    }

    if (pathname === "/api/sync") {
      if (method === "GET") {
        return Response.json({
          ok: true,
          source: "local",
          articles: null,
          config: null,
        });
      }
      if (method === "POST") {
        const authHeader = request.headers.get("x-admin-password") || "";
        if (authHeader !== expectedPassword) {
          return Response.json(
            { ok: false, error: "Unauthorized: Invalid password" },
            { status: 401 },
          );
        }
        return Response.json({
          ok: true,
          syncedTo: "local",
          timestamp: Date.now(),
        });
      }
    }

    if (pathname.startsWith("/api/")) {
      return Response.json(
        {
          ok: false,
          error:
            "This API endpoint requires the Node.js/Docker server or Cloudflare Pages Functions runtime.",
        },
        { status: 501 },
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
