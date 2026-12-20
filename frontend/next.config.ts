import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

/**
 * Security headers for all pages and /api.
 * Docs: node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/headers.md
 */
const securityHeaders = [
  // The site can't be embedded in a foreign <iframe> (clickjacking protection,
  // e.g. an invisible "Delete account"/Ban button over someone else's page)
  { key: "X-Frame-Options", value: "DENY" },
  // CSP only with directives that break nothing. No script-src/nonce for now,
  // that's a separate task (Next's inline scripts have to be allowed).
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
  // Stop the browser from guessing the content type
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Only the origin, without path or query, is sent to other sites
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The site doesn't need camera, microphone or geolocation
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // HSTS only in production: localhost has no HTTPS
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // Don't send "X-Powered-By: Next.js", one less hint for attackers
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  images: {
    /**
     * Hosts allowed to serve avatars and covers.
     * Add your storage domain here instead of opening everything up.
     */
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      // localhost is for development only: in production the image optimizer
      // must not reach internal server addresses (SSRF)
      ...(isProduction ? [] : [{ protocol: "http" as const, hostname: "localhost" }]),
    ],
  },
};

export default nextConfig;
