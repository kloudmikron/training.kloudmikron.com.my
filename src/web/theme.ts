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
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(savedTheme);
  return [theme, (t: Theme) => { applyTheme(t); setTheme(t); }] as const;
}
