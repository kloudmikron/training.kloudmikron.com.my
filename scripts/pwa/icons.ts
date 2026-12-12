/**
 * Renders the app icons (decision 0020) to public/icons/ with Playwright's Chromium.
 * Original monogram only: "KM" in Inter on sage, with an amber bar. No AWS marks.
 * Run: npx tsx scripts/pwa/icons.ts (the PNGs are committed; rerun only when the design changes).
 */
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const font = readFileSync(fileURLToPath(new URL("../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", import.meta.url))).toString("base64");
const out = (name: string) => fileURLToPath(new URL(`../../public/icons/${name}`, import.meta.url));

const SAGE = "#4f6654";
const IVORY = "#f7f3ed";
const AMBER = "#d9822b";

/** `safe` is the share of the canvas the artwork may use: maskable icons keep it inside the central 80% circle. */
function svg(safe: number) {
  const s = 512 * safe;
  const o = (512 - s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${SAGE}"/>
  <g transform="translate(${o} ${o}) scale(${safe})">
    <text x="256" y="300" text-anchor="middle" font-family="InterIcon" font-weight="700" font-size="220" letter-spacing="-8" fill="${IVORY}">KM</text>
    <rect x="146" y="340" width="220" height="26" rx="13" fill="${AMBER}"/>
  </g>
</svg>`;
}

const icons: [name: string, size: number, safe: number][] = [
  ["icon-192.png", 192, 1],
  ["icon-512.png", 512, 1],
  ["maskable-512.png", 512, 0.72],
  ["apple-touch-icon.png", 180, 0.9],
];

const browser = await chromium.launch();
for (const [name, size, safe] of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>@font-face{font-family:InterIcon;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900}
html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(safe)}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(name), omitBackground: false });
  await page.close();
  console.log(`wrote public/icons/${name} (${size}×${size})`);
}
await browser.close();
