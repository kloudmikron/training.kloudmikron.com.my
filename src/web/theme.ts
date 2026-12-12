import { useState } from "react";

export type Theme = "system" | "light" | "dark";
const KEY = "theme";

/** The saved choice; "system" when nothing is saved or storage is blocked. */
export function savedTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

/** Sets <html data-theme> (styles.css reads it) and remembers the choice on this device only. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  syncThemeColor(theme);
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

const BAR = { light: "#f7f3ed", dark: "#161816" } as const;

/** Keeps the phone's status bar (installed app and browser) the same colour as the chosen theme. */
export function syncThemeColor(theme: Theme) {
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const scheme = meta.media.includes("dark") ? "dark" : "light";
    meta.content = BAR[theme === "system" ? scheme : theme];
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(savedTheme);
  return [theme, (t: Theme) => { applyTheme(t); setTheme(t); }] as const;
}
