import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Reads the colour tokens of one theme block out of styles.css. */
const css = readFileSync(new URL("../src/web/styles.css", import.meta.url), "utf8");
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};
const ratio = (a: string, b: string) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// [foreground, background, minimum]: 4.5 for text, 3 for control borders and focus rings (WCAG 1.4.3, 1.4.11).
const pairs: [string, string, number][] = [
  ["foreground", "background", 4.5],
  ["foreground", "card", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["primary", "background", 4.5],
  ["primary", "card", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["accent-foreground", "accent", 4.5],
  ["highlight-foreground", "highlight", 4.5],
  ["highlight", "background", 4.5],
  ["highlight", "card", 3],
  ["foreground", "highlight-soft", 4.5],
  ["destructive", "background", 4.5],
  ["destructive", "card", 4.5],
  ["foreground", "destructive-soft", 4.5],
  ["background", "destructive", 4.5],
  ["input", "background", 3],
  ["input", "card", 3],
  ["ring", "background", 3],
  ["primary", "accent", 3],
];

const themes = { light: tokens(":root {"), dark: tokens(':root[data-theme="dark"] {'), "dark (device)": tokens(':root:not([data-theme="light"]) {') };

describe("design tokens meet WCAG 2.2 AA contrast", () => {
  it("system dark and forced dark use identical values", () => {
    expect(themes["dark (device)"]).toEqual(themes.dark);
  });
  for (const [name, t] of Object.entries(themes))
    for (const [fg, bg, min] of pairs)
      it(`${name}: ${fg} on ${bg} >= ${min}`, () => {
        expect(t[fg], `missing --${fg}`).toBeDefined();
        expect(t[bg], `missing --${bg}`).toBeDefined();
        expect(ratio(t[fg] ?? "", t[bg] ?? "")).toBeGreaterThanOrEqual(min);
      });
});
