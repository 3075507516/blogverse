interface CFEnv {
  PASSWORD?: string;
  ADMIN_PASSWORD?: string;
  VITE_PASSWORD?: string;
}

export async function onRequestPost(context: {
  request: Request;
  env: CFEnv;
}): Promise<Response> {
  const { request, env } = context;
  const expected = env.PASSWORD || env.ADMIN_PASSWORD || env.VITE_PASSWORD || "123456";

  try {
    const body = (await request.json()) as { password?: string };
    if (body?.password === expected) {
      return Response.json({ ok: true, message: "Authentication successful" });
    }
    return Response.json({ ok: false, error: "Invalid password" }, { status: 401 });
  } catch {
    return Response.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }
}
