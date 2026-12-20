"use server";

// Server Functions (Server Actions) for the Appearance tab.
// "use server" turns every exported async function into a server function:
// the client component calls it like a normal function and Next sends the POST itself.
// Docs: node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cookies.md
// ("Understanding cookie behavior in Server Functions") and 01-getting-started/07-mutating-data.md.

import { cookies } from "next/headers";
import {
  POEM_SIZE_COOKIE,
  POEM_SIZES,
  THEME_COOKIE,
  THEMES,
  type PoemSize,
  type Theme,
} from "@/lib/preferences";

const ONE_YEAR = 60 * 60 * 24 * 365;

// Server Function arguments come from the client, so validate them like any other input
async function setPreferenceCookie(name: string, value: string) {
  const store = await cookies();
  store.set(name, value, {
    path: "/",
    maxAge: ONE_YEAR,
    sameSite: "lax",
    // Only the server (layout) reads this cookie, browser JS doesn't need it
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  // No refresh() needed: after a cookie change in a Server Action Next re-renders
  // the current page with the layout, which reads the new value.
}

export async function setTheme(theme: Theme): Promise<{ ok: boolean }> {
  if (!THEMES.includes(theme)) return { ok: false };
  await setPreferenceCookie(THEME_COOKIE, theme);
  return { ok: true };
}

export async function setPoemSize(poemSize: PoemSize): Promise<{ ok: boolean }> {
  if (!POEM_SIZES.includes(poemSize)) return { ok: false };
  await setPreferenceCookie(POEM_SIZE_COOKIE, poemSize);
  return { ok: true };
}
