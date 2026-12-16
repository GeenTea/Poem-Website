import { NextResponse, type NextRequest } from "next/server";
import { backendHeaders } from "./app/api/auth/client-headers";

// Next 16: этот файл (раньше middleware.ts) выполняется на сервере ДО страницы или route handler.
// Задача — незаметно обновлять accessToken: он живёт 1 час, а refreshToken — 30 дней.
// Если accessToken нет или он вот-вот истечёт, берём новый у бэкенда (POST /auth/refresh).

const API_URL = process.env.API_URL ?? "http://localhost:3001";
const REFRESH_MARGIN_SECONDS = 60; // обновляем заранее, за минуту до конца

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/** true, если токена нет или он истекает в ближайшую минуту. Подпись не проверяем — это делает бэкенд */
function needsRefresh(token: string | undefined): boolean {
  if (!token) return true;
  try {
    // JWT = header.payload.signature; payload — JSON в base64url
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof exp !== "number" || exp - Date.now() / 1000 < REFRESH_MARGIN_SECONDS;
  } catch {
    return true; // испорченный токен — пробуем обновить
  }
}

/**
 * Продолжить запрос с изменёнными cookie: заголовок Cookie переписываем, чтобы страница /
 * route handler В ЭТОМ ЖЕ запросе через cookies() увидели уже новый токен (или его отсутствие).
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
// Единственный маршрут, который принимает файл (multipart/form-data), — загрузка аватара
const MULTIPART_PATHS = new Set(["/api/users/me/avatar"]);

function forbidden(message: string) {
  return NextResponse.json({ message }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

/**
 * Защита от CSRF для изменяющих запросов к /api/* (вход, регистрация, удаление и т.п.).
 * Чужой сайт может отправить <form method="post" action="https://наш-сайт/api/auth/login">,
 * и браузер выполнит её. Такую форму отличают два признака:
 * 1) заголовок Origin с чужим доменом (браузер ставит его сам, подделать нельзя);
 * 2) Content-Type: обычная HTML-форма умеет только text/plain, urlencoded и multipart,
 *    а наши клиенты шлют application/json (его чужой сайт без разрешения CORS отправить не может).
 * Server Actions (app/settings/actions.ts) идут POST-ом на адрес страницы, а не на /api, — их это не касается.
 * Возвращает ответ 403 или null, если запрос в порядке.
 */
function checkCsrf(request: NextRequest): NextResponse | null {
  if (!UNSAFE_METHODS.has(request.method)) return null;

  const origin = request.headers.get("origin");
  if (origin) {
    let originHost: string;
    try {
      // "null" (sandbox-iframe, file://) не разбирается как URL — тоже отказ
      originHost = new URL(origin).host;
    } catch {
      return forbidden("Cross-origin request blocked");
    }
    // Хост, на который пришёл запрос (на Vercel за прокси он может быть в X-Forwarded-Host)
    const hosts = new Set(
      [request.nextUrl.host, request.headers.get("host"), request.headers.get("x-forwarded-host")].filter(
        (host): host is string => Boolean(host),
      ),
    );
    if (!hosts.has(originHost)) return forbidden("Cross-origin request blocked");
  }

  // Запросы без тела (выход, лайк, DELETE) Content-Type не нужен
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

  // Защита /api от CSRF — до всего остального
  if (pathname.startsWith("/api/")) {
    const blocked = checkCsrf(request);
    if (blocked) return blocked;
    // Аватары публичные — обновлять ради них токен незачем
    if (pathname.startsWith("/api/uploads/")) return NextResponse.next();
  }

  const refreshToken = request.cookies.get("refreshToken")?.value;

  // Гость, или токен ещё свежий — ничего не делаем (никаких запросов к бэкенду)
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
    // Бэкенд недоступен — не выкидываем пользователя, просто идём дальше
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
    // Сессия закрыта или истекла (401) либо аккаунт забанен (403) — пользователь становится гостем.
    // Cookie стираем, иначе каждый следующий запрос снова пытался бы обновить токен
    request.cookies.delete("accessToken");
    request.cookies.delete("refreshToken");
    const response = continueWithCookies(request);
    response.cookies.delete("accessToken");
    response.cookies.delete("refreshToken");
    return response;
  }

  // Другая ошибка бэкенда (500 и т.п.) — оставляем cookie как есть
  return NextResponse.next();
}

export const config = {
  // Все страницы, кроме статики Next, картинок и файлов с расширением (favicon.ico, *.svg …).
  // В строке нужны двойные слэши: "\\." — это regex \. (точка). Раньше было "\." — JS превращал
  // его в обычную точку, и под исключение попадали пути вроде /poems/new.
  // Второй шаблон — весь /api целиком (даже /api/...file.ext): там работает защита от CSRF.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.\\w+$).*)", "/api/:path*"],
};
