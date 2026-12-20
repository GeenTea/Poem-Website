import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { backendHeaders } from "../auth/client-headers";

// Proxy to NestJS: /api/<path> -> ${API_URL}/<path>.
// The browser can't see the httpOnly accessToken cookie but the server can,
// so the token becomes an Authorization header here.
const API_URL = process.env.API_URL ?? "http://localhost:3001";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Allowlist of backend paths and methods the browser may call through the proxy.
 * Anything else is 404 so stray or new internal backend routes aren't exposed.
 * Added a new browser request? Add it here too.
 * (Server Components call the backend directly via API_URL, so they skip this.)
 */
const ROUTES: Array<{ pattern: RegExp; methods: Method[] }> = [
  // Poems, likes, comments and replies
  { pattern: /^poems(\/[^/]+)*$/, methods: ["GET", "POST", "PATCH", "DELETE"] },
  // Own profile and settings (DELETE /users/me goes through app/api/account/delete, which also clears cookies)
  { pattern: /^users\/me(\/[^/]+)*$/, methods: ["GET", "POST", "PATCH"] },
  // Follow an author
  { pattern: /^users\/[^/]+\/follow$/, methods: ["POST", "DELETE"] },
  // Notifications
  { pattern: /^notifications(\/[^/]+)*$/, methods: ["GET", "PATCH"] },
  // Reports: create and (moderator) close
  { pattern: /^reports$/, methods: ["POST"] },
  { pattern: /^reports\/[^/]+\/resolve$/, methods: ["POST"] },
  // User moderation: ban/unban and role
  { pattern: /^admin\/users\/[^/]+\/ban$/, methods: ["POST", "DELETE"] },
  { pattern: /^admin\/users\/[^/]+\/role$/, methods: ["PATCH"] },
  // Active sessions: list, sign out everywhere else, sign out one device
  { pattern: /^auth\/sessions(\/[^/]+)?$/, methods: ["GET", "DELETE"] },
  // Password recovery steps 1-2 (step 3 is app/api/auth/password/reset)
  { pattern: /^auth\/password\/(forgot|verify)$/, methods: ["POST"] },
  // Uploaded avatars
  { pattern: /^uploads\/avatars\/[^/]+$/, methods: ["GET"] },
];

/**
 * Path segments arrive already decoded by Next ("%2E%2E" -> ".."). Drop them:
 * otherwise fetch would normalize "users/me/../find-all-users" to "/users/find-all-users"
 * and bypass the allowlist.
 */
function isSafeSegment(segment: string) {
  return (
    segment !== "" &&
    segment !== "." &&
    segment !== ".." &&
    !/[\/\\\x00-\x1f\x7f]/.test(segment)
  );
}

/** 404: path not in the allowlist, 405: path exists but wrong method, null: allowed */
function checkAccess(path: string[], method: string): 404 | 405 | null {
  if (!path.every(isSafeSegment)) return 404;
  const joined = path.join("/");
  const route = ROUTES.find((r) => r.pattern.test(joined));
  if (!route) return 404;
  return route.methods.includes(method as Method) ? null : 405;
}

async function proxy(request: NextRequest, ctx: RouteContext<"/api/[...path]">) {
  const { path } = await ctx.params;

  const denied = checkAccess(path, request.method);
  if (denied) {
    return Response.json(
      { message: denied === 404 ? "Not Found" : "Method Not Allowed" },
      { status: denied, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
    );
  }

  const isUpload = path[0] === "uploads";
  const { search } = new URL(request.url);
  const target = `${API_URL}/${path.map(encodeURIComponent).join("/")}${search}`;

  // Client IP and shared secret, per the rate-limiting contract with the backend
  const headers = new Headers(backendHeaders(request.headers));
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);

  // Avatars are public, no token needed
  const token = isUpload ? undefined : (await cookies()).get("accessToken")?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  try {
    const res = await fetch(target, {
      method: request.method,
      headers,
      // arrayBuffer instead of text(), otherwise binary files (avatars) get corrupted
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
    });

    // Poems, likes or comments changed: drop the feed cache ("poems" tag in lib/poem-api.ts)
    // so the feed doesn't serve stale data for up to a minute.
    if (hasBody && res.ok && path[0] === "poems") {
      revalidateTag("poems", { expire: 0 });
    }

    return new Response(res.status === 204 ? null : res.body, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "application/json",
        // API responses are per-user: keep them out of browser and CDN caches.
        // Avatars are the same for everyone and get a new filename on every upload, so they can be cached.
        "Cache-Control": isUpload && res.ok ? "public, max-age=3600" : "no-store",
        // Stop the browser from sniffing types: JSON or images must never run as HTML/JS
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("API proxy error:", error);
    return Response.json(
      { message: "API is unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
    );
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
