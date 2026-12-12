import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isIOS } from "../src/web/pwa.ts";

const pngSize = (path: string) => {
  const b = readFileSync(path);
  expect(b.subarray(1, 4).toString()).toBe("PNG");
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe("web app manifest (decision 0020)", () => {
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));

  it("has what Chromium needs to offer install", () => {
    expect(m.name).toBe("KM Training Center");
    expect(m.short_name.length).toBeLessThanOrEqual(12); // fits under a home-screen icon
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    const sizes = m.icons.filter((i: { purpose: string }) => i.purpose === "any").map((i: { sizes: string }) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  });

  it("every icon file exists at the size it claims", () => {
    for (const i of m.icons) expect(pngSize(`public${i.src}`), i.src).toBe(i.sizes);
    expect(pngSize("public/icons/apple-touch-icon.png")).toBe("180x180");
  });

  it("makes no AWS affiliation claim", () => {
    expect(JSON.stringify(m)).toMatch(/Independent study tool/);
    expect(JSON.stringify(m)).not.toMatch(/official|endorsed|by AWS/i);
  });
});

describe("isIOS", () => {
  it("spots iPhone and iPadOS (which claims to be a Mac)", () => {
    expect(isIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIOS("Mozilla/5.0 (Linux; Android 15; Pixel 7)", 5)).toBe(false);
  });
});
