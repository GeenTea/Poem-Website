// Server-only module: importing it from a client component fails the build with a clear error
import "server-only";

import { cookies } from "next/headers";

// Appearance settings. Stored in cookies (not localStorage) so the server can render
// the page with the right theme and font size straight away, with no flash on load.

export type Theme = "light" | "dark";
export type PoemSize = "s" | "m" | "l";

export const THEME_COOKIE = "theme";
export const POEM_SIZE_COOKIE = "poemSize";

export const THEMES: Theme[] = ["light", "dark"];
export const POEM_SIZES: PoemSize[] = ["s", "m", "l"];

export const DEFAULT_PREFERENCES = { theme: "light" as Theme, poemSize: "m" as PoemSize };

export interface Preferences {
  theme: Theme;
  poemSize: PoemSize;
}

/** Server only. Unknown cookie value -> default */
export async function getPreferences(): Promise<Preferences> {
  const store = await cookies();
  const theme = store.get(THEME_COOKIE)?.value as Theme | undefined;
  const poemSize = store.get(POEM_SIZE_COOKIE)?.value as PoemSize | undefined;
  return {
    theme: theme && THEMES.includes(theme) ? theme : DEFAULT_PREFERENCES.theme,
    poemSize: poemSize && POEM_SIZES.includes(poemSize) ? poemSize : DEFAULT_PREFERENCES.poemSize,
  };
}
