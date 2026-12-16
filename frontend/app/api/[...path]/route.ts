import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { backendHeaders } from "../auth/client-headers";

// Прокси к NestJS: /api/<path> → ${API_URL}/<path>.
// Браузер не видит httpOnly-cookie accessToken, а сервер видит —
// поэтому здесь токен превращается в заголовок Authorization.
const API_URL = process.env.API_URL ?? "http://localhost:3001";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Allowlist: какие пути бэкенда браузер может вызвать через прокси и какими методами.
 * Составлен по реальным запросам фронтенда (lib/*-api.ts, components/**). Всё остальное — 404,
 * чтобы случайно оставленные или новые служебные маршруты бэкенда не торчали наружу.
 * Добавили новый запрос из браузера — допишите его сюда.
 * (Server Components ходят на бэкенд напрямую, через API_URL, — им allowlist не нужен.)
 */
const ROUTES: Array<{ pattern: RegExp; methods: Method[] }> = [
  // Стихи, лайки, комментарии и ответы: /poems/:id, /poems/:id/likes, /poems/:id/comments/...
  { pattern: /^poems(\/[^/]+)*$/, methods: ["GET", "POST", "PATCH", "DELETE"] },
  // Свой профиль и настройки: /users/me, /users/me/avatar, /users/me/password, /users/me/email/code …
  // (DELETE /users/me — только через app/api/account/delete, который ещё и стирает cookie)
  { pattern: /^users\/me(\/[^/]+)*$/, methods: ["GET", "POST", "PATCH"] },
  // Подписка на автора
  { pattern: /^users\/[^/]+\/follow$/, methods: ["POST", "DELETE"] },
  // Уведомления: список, /unread-count, /:id/read, /read-all
  { pattern: /^notifications(\/[^/]+)*$/, methods: ["GET", "PATCH"] },
  // Жалобы: создать и (модератор) закрыть
  { pattern: /^reports$/, methods: ["POST"] },
  { pattern: /^reports\/[^/]+\/resolve$/, methods: ["POST"] },
  // Модерация пользователей: бан/разбан и роль
  { pattern: /^admin\/users\/[^/]+\/ban$/, methods: ["POST", "DELETE"] },
  { pattern: /^admin\/users\/[^/]+\/role$/, methods: ["PATCH"] },
  // «Активные сеансы»: список, выйти везде кроме этого, выйти на одном устройстве
  { pattern: /^auth\/sessions(\/[^/]+)?$/, methods: ["GET", "DELETE"] },
  // Восстановление пароля, шаги 1–2 (шаг 3 — app/api/auth/password/reset)
  { pattern: /^auth\/password\/(forgot|verify)$/, methods: ["POST"] },
  // Загруженные аватары
  { pattern: /^uploads\/avatars\/[^/]+$/, methods: ["GET"] },
];

/**
 * Сегменты пути уже раскодированы Next ("%2E%2E" → ".."). Такие сегменты отбрасываем:
 * иначе fetch нормализовал бы "users/me/../find-all-users" в "/users/find-all-users"
 * и обошёл allowlist.
 */
function isSafeSegment(segment: string) {
  return (
    segment !== "" &&
    segment !== "." &&
    segment !== ".." &&
    !/[\/\\\x00-\x1f\x7f]/.test(segment)
  );
}

/** 404 — путь не из allowlist, 405 — путь есть, но метод не тот, null — можно */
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

  // IP клиента и общий секрет — по контракту с бэкендом (rate limiting)
  const headers = new Headers(backendHeaders(request.headers));
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);

  // Аватары публичные — токен им не нужен
  const token = isUpload ? undefined : (await cookies()).get("accessToken")?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  try {
    const res = await fetch(target, {
      method: request.method,
      headers,
      // arrayBuffer, а не text(): иначе двоичные файлы (аватары) испортятся при пересылке
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
    });

    // Стихи, лайки, комментарии изменились → сбрасываем кэш ленты (тег "poems" в lib/poem-api.ts),
    // иначе лента показывала бы старые данные до минуты.
    if (hasBody && res.ok && path[0] === "poems") {
      revalidateTag("poems", { expire: 0 });
    }

    return new Response(res.status === 204 ? null : res.body, {
      status: res.status,
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "application/json",
        // Ответы API персональные — браузер и CDN не должны их кэшировать.
        // Аватары одинаковы для всех, а имя файла меняется при каждой загрузке — их можно кэшировать.
        "Cache-Control": isUpload && res.ok ? "public, max-age=3600" : "no-store",
        // Браузер не должен «угадывать» тип: JSON или картинка не исполнятся как HTML/JS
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
