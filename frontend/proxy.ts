import { NextResponse, type NextRequest } from "next/server";
import { backendHeaders } from "./app/api/auth/client-headers";

// Next 16: this file (formerly middleware.ts) runs on the server BEFORE the page or route handler.
// It silently refreshes the accessToken: it lives 1 hour, the refreshToken 30 days.
// If the accessToken is missing or about to expire, we get a new one from the backend (POST /auth/refresh).

const API_URL = process.env.API_URL ?? "http://localhost:3001";
const REFRESH_MARGIN_SECONDS = 60; // refresh a minute early

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/** true if the token is missing or expires within the next minute. Signature is not checked here, the backend does that */
function needsRefresh(token: string | undefined): boolean {
  if (!token) return true;
  try {
    // JWT = header.payload.signature; payload is base64url JSON
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof exp !== "number" || exp - Date.now() / 1000 < REFRESH_MARGIN_SECONDS;
  } catch {
    return true; // malformed token, try to refresh
  }
}

/**
 * Continue the request with modified cookies. We rewrite the Cookie header so the page /
 * route handler sees the new token (or none) via cookies() in this same request.
 */
function continueWithCookies(request: NextRequest) {
  const headers = new Headers(request.headers);
  const cookieHeader = request.cookies
    .getAll()
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
    .join("; ");
  if (cookieHeader) headers.set("cookie", cookieHeader);
  else headers.delete("cookie");

  return NextResponse.next({ request: { headers } });
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// The only route that accepts a file (multipart/form-data) is the avatar upload
const MULTIPART_PATHS = new Set(["/api/users/me/avatar"]);

function forbidden(message: string) {
  return NextResponse.json({ message }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

/**
 * CSRF protection for state-changing /api/* requests (login, register, delete, etc.).
 * Another site can submit <form method="post" action="https://our-site/api/auth/login"> and the
 * browser will send it. Such a form is recognisable by two things:
 * 1) an Origin header with a foreign domain (set by the browser, can't be forged);
 * 2) Content-Type: a plain HTML form can only send text/plain, urlencoded or multipart,
 *    while our clients send application/json, which a foreign site can't send without CORS approval.
 * Server Actions (app/settings/actions.ts) POST to the page URL, not /api, so they are not affected.
 * Returns a 403 response, or null if the request is fine.
 */
function checkCsrf(request: NextRequest): NextResponse | null {
  if (!UNSAFE_METHODS.has(request.method)) return null;

  const origin = request.headers.get("origin");
  if (origin) {
    let originHost: string;
    try {
      // "null" (sandboxed iframe, file://) doesn't parse as a URL; reject that too
      originHost = new URL(origin).host;
    } catch {
      return forbidden("Cross-origin request blocked");
    }
    // Host the request was sent to (behind Vercel's proxy it may be in X-Forwarded-Host)
    const hosts = new Set(
      [request.nextUrl.host, request.headers.get("host"), request.headers.get("x-forwarded-host")].filter(
        (host): host is string => Boolean(host),
      ),
    );
    if (!hosts.has(originHost)) return forbidden("Cross-origin request blocked");
  }

  // Requests without a body (logout, like, DELETE) don't need a Content-Type
  const length = request.headers.get("content-length");
  const hasBody = (length !== null && length !== "0") || request.headers.has("transfer-encoding");
  if (!hasBody) return null;

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.startsWith("application/json")) return null;
  if (MULTIPART_PATHS.has(request.nextUrl.pathname) && contentType.startsWith("multipart/form-data")) {
    return null;
  }
  return forbidden("Unsupported content type");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // CSRF check for /api comes first
  if (pathname.startsWith("/api/")) {
    const blocked = checkCsrf(request);
    if (blocked) return blocked;
    // Avatars are public, no point refreshing the token for them
    if (pathname.startsWith("/api/uploads/")) return NextResponse.next();
  }

  const refreshToken = request.cookies.get("refreshToken")?.value;

  // Guest, or token still fresh: do nothing (no backend calls)
  if (!refreshToken || !needsRefresh(request.cookies.get("accessToken")?.value)) {
    return NextResponse.next();
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...backendHeaders(request.headers) },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
  } catch (error) {
    // Backend is down: don't log the user out, just carry on
    console.error("Token refresh failed:", error);
    return NextResponse.next();
  }

  if (res.ok) {
    const { accessToken } = (await res.json()) as { accessToken: string };
    request.cookies.set("accessToken", accessToken);
    const response = continueWithCookies(request);
    response.cookies.set("accessToken", accessToken, { ...cookieBase, maxAge: 60 * 60 });
    return response;
  }

  if (res.status === 401 || res.status === 403) {
    // Session closed or expired (401), or account banned (403): the user becomes a guest.
    // Clear the cookies, otherwise every following request would try to refresh again
    request.cookies.delete("accessToken");
    request.cookies.delete("refreshToken");
    const response = continueWithCookies(request);
    response.cookies.delete("accessToken");
    response.cookies.delete("refreshToken");
    return response;
  }

  // Other backend error (500 etc.): leave the cookies as they are
  return NextResponse.next();
}

export const config = {
  // All pages except Next static files, images and files with an extension (favicon.ico, *.svg ...).
  // The string needs double backslashes: "\\." is the regex \. (a dot). A single "\." was turned by JS
  // into a plain dot, so paths like /poems/new fell under the exclusion.
  // The second pattern is all of /api (even /api/...file.ext), where the CSRF check runs.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.\\w+$).*)", "/api/:path*"],
};
