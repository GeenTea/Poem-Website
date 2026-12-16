import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

/**
 * Заголовки безопасности для всех страниц и /api.
 * Документация: node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/headers.md
 */
const securityHeaders = [
  // Сайт нельзя встроить в чужой <iframe> — защита от кликджекинга
  // (невидимая кнопка «Delete account»/Ban поверх чужой страницы)
  { key: "X-Frame-Options", value: "DENY" },
  // CSP только с директивами, которые ничего не ломают. script-src/nonce пока не вводим —
  // это отдельная задача (нужно разрешить inline-скрипты Next).
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  // Браузер не «угадывает» тип файла по содержимому
  { key: "X-Content-Type-Options", value: "nosniff" },
  // На чужие сайты уходит только домен, без пути и параметров
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Камера, микрофон и геолокация сайту не нужны
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // HSTS — только в production: на localhost нет HTTPS
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // Не отдавать «X-Powered-By: Next.js» — меньше подсказок атакующему
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  images: {
    /**
     * Хосты, с которых разрешено грузить аватары и обложки.
     * Добавляйте сюда домен вашего хранилища вместо того, чтобы открывать всё.
     */
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      // localhost — только для разработки: в production оптимизатор картинок
      // не должен ходить на внутренние адреса сервера (SSRF)
      ...(isProduction ? [] : [{ protocol: "http" as const, hostname: "localhost" }]),
    ],
  },
};

export default nextConfig;
