interface R2Bucket {
  put: (
    key: string,
    value: ArrayBuffer | Uint8Array,
    opts?: { httpMetadata?: { contentType?: string } },
  ) => Promise<unknown>;
  get: (key: string) => Promise<{
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
  } | null>;
}

interface CFEnv {
  PASSWORD?: string;
  ADMIN_PASSWORD?: string;
  VITE_PASSWORD?: string;
  BUCKET?: R2Bucket;
}

export async function onRequestPost(context: {
  request: Request;
  env: CFEnv;
}): Promise<Response> {
  const { request, env } = context;
  const expected = env.PASSWORD || env.ADMIN_PASSWORD || env.VITE_PASSWORD || "123456";
  if ((request.headers.get("x-admin-password") || "") !== expected) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!env.BUCKET) {
    return Response.json(
      { ok: false, error: "R2 BUCKET binding not configured in Cloudflare Pages" },
      { status: 400 },
    );
  }

  const { dataUrl } = (await request.json()) as { dataUrl?: string };
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return Response.json({ ok: false, error: "Invalid dataUrl" }, { status: 400 });
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return Response.json({ ok: false, error: "Invalid base64 payload" }, { status: 400 });
  }

  const mimeType = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const ext = mimeType.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
  const key = `uploads/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  await env.BUCKET.put(key, bytes, { httpMetadata: { contentType: mimeType } });

  return Response.json({
    ok: true,
    storage: "r2",
    key,
    url: `/api/upload?key=${encodeURIComponent(key)}`,
  });
}

export async function onRequestGet(context: {
  request: Request;
  env: CFEnv;
}): Promise<Response> {
  const { request, env } = context;
  if (!env.BUCKET) {
    return new Response("R2 BUCKET not bound", { status: 404 });
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return new Response("Invalid key", { status: 400 });
  }

  const obj = await env.BUCKET.get(key);
  if (!obj) {
    return new Response("Object not found", { status: 404 });
  }

  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
