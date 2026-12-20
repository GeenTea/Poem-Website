import "server-only";
import { headers } from "next/headers";
import { backendHeaders } from "@/app/api/auth/client-headers";

/**
 * X-Client-IP / X-Proxy-Secret headers for backend requests made from Server Components.
 * Without them the backend rate-limits by the Vercel servers' IP, i.e. one shared bucket for all visitors.
 * headers() makes the page dynamic, so use this only with cache: "no-store" requests,
 * not with the cached (revalidate) feed requests.
 */
export async function requestBackendHeaders(): Promise<Record<string, string>> {
  return backendHeaders(await headers());
}
