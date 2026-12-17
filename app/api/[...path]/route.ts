import type { NextRequest } from "next/server";
import { isIP } from "node:net";

const noStore = { "Cache-Control": "private, no-store" };
function error(status: number, detail: string) {
  return Response.json({ detail }, { status, headers: noStore });
}
async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname.slice(5);
  const post = req.method === "POST";
  if (
    post
      ? !/^(?:(?:student|partner|admin|auth)\/[a-z-]+|recommend|survey|simulate)$/.test(
          path,
        ) || path === "admin/reset"
      : path !== "state"
  )
    return error(404, "Unknown API route");
  const hosted =
    process.env.VERCEL === "1" || process.env.APP_ENV === "production";
  const backend = process.env.API_URL;
  const trusted = process.env.APP_ORIGIN;
  const token = process.env.PROXY_SECRET;
  if (
    !backend ||
    (hosted &&
      (!token ||
        !/^[a-f0-9]{64}$/.test(token) ||
        !trusted ||
        ![backend, trusted].every((x) =>
          /^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(x),
        )))
  )
    return error(503, "Service configuration unavailable");
  const origin = req.headers.get("origin");
  if (
    hosted &&
    (req.headers.get("host") !== new URL(trusted!).host ||
      (post && origin !== trusted) ||
      (origin && origin !== trusted) ||
      req.headers.get("sec-fetch-site") === "cross-site")
  )
    return error(403, "Request origin rejected");
  if (
    post &&
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    return error(415, "JSON required");
  const headers = new Headers();
  const session = req.cookies.get("campus")?.value;
  if (session && /^[A-Za-z0-9_-]+$/.test(session))
    headers.set("cookie", "campus=" + session);
  if (post) headers.set("content-type", "application/json");
  if (origin) headers.set("origin", origin);
  if (hosted) {
    headers.set("x-campus-proxy", token!);
    const ip = req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim();
    if (ip && isIP(ip)) headers.set("x-campus-client", ip);
  }
  try {
    const url = new URL("/" + path, backend);
    const campus = req.nextUrl.searchParams.get("campus");
    if (campus) url.searchParams.set("campus", campus);
    const upstream = await fetch(url, {
      method: req.method,
      headers,
      body: post ? await req.text() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    if (upstream.status >= 500)
      return error(502, "Service unavailable. Please retry.");
    const out = new Headers({ ...noStore, "Content-Type": "application/json" });
    const cookie = upstream.headers.get("set-cookie");
    if (cookie?.startsWith("campus=")) out.set("set-cookie", cookie);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: out,
    });
  } catch {
    return error(502, "Service unavailable. Please retry.");
  }
}
export { proxy as GET, proxy as POST };
