import "server-only";
import { headers } from "next/headers";
import { backendHeaders } from "@/app/api/auth/client-headers";

/**
 * Заголовки контракта X-Client-IP / X-Proxy-Secret для запросов к бэкенду из Server Components.
 * Без них бэкенд считает лимиты запросов по IP серверов Vercel — то есть общими для всех посетителей.
 * headers() делает страницу динамической, поэтому — только в запросах с cache: "no-store",
 * не в кэшируемых (revalidate) запросах ленты.
 */
export async function requestBackendHeaders(): Promise<Record<string, string>> {
  return backendHeaders(await headers());
}
