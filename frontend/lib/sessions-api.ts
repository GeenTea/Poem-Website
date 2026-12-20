// Client API for "Active sessions" (browser). The token is added by the app/api/[...path] proxy.

export interface ActiveSession {
  id: string;
  device: string; // e.g. "Chrome on Windows", parsed from the User-Agent by the backend
  kind: "mobile" | "desktop";
  ip: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean; // this browser's session
}

async function request<T>(method: "GET" | "DELETE", path = ""): Promise<T> {
  const res = await fetch(`/api/auth/sessions${path}`, { method, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new Error(message || "Something went wrong. Please try again.");
  }
  return data as T;
}

export const sessionsApi = {
  list: () => request<ActiveSession[]>("GET"),
  /** Sign out one device (not the current one, which uses the regular logout) */
  revoke: (id: string) => request<{ ok: true }>("DELETE", `/${encodeURIComponent(id)}`),
  /** Sign out everywhere except this browser */
  revokeOthers: () => request<{ revoked: number }>("DELETE"),
};
