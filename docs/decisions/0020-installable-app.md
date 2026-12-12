# 0020 · Installable app (PWA), no offline yet

Date: 2026-12-12 · Status: accepted

## Context
The owner asked for the PWA now, with offline use and sync left for later. The plan keeps a PWA for flash cards (PLAN-cloudflare.md).

## Decision
- **Manifest** `public/manifest.webmanifest`: name "KM Training Center", short name "KM Training" (fits under a home-screen icon), `start_url` and `scope` "/", `display: standalone`, portrait, dark splash and bar colour (#161816).
- **Icons** in `public/icons/`: an original "KM" monogram in Inter on sage (#4f6654) with an amber bar. 192 and 512 px (`any`), a 512 px `maskable` with the art inside the safe zone, and a 180 px `apple-touch-icon`. No AWS marks. They are made by `scripts/pwa/icons.ts` (Playwright renders an SVG) and the PNGs are committed.
- **Install button** on the Account screen, the only place, so study screens stay clean. In Chromium browsers (Chrome, Edge, Brave, Samsung Internet) we hold the `beforeinstallprompt` event and replay it from "Install app". iPhone and iPad Safari never fire it, so they get the Share → Add to Home Screen steps as text. Inside the installed app the section says so; where install isn't possible (Firefox desktop) it is hidden.
- **Full-screen safe areas**: `viewport-fit=cover`, and the header, study screen and bottom menu pad for the notch and home bar.
- **Status-bar colour** follows the theme: two `theme-color` tags by OS scheme, overridden when the person picks Light or Dark.
- **No service worker yet.** Current Chromium no longer needs one to offer install. The service worker comes with offline use, and with it the "new version available" banner, so we don't ship caching we don't test.

## Consequences
- Without a service worker, the installed app needs a connection, as the website does.
- Every deploy is picked up on the next open: nothing is cached beyond normal HTTP caching.
- Tests: `tests/pwa.test.ts` (manifest fields, icon sizes match their files, no affiliation claim), `tests/e2e/pwa.spec.ts` (manifest served, Chrome's parser reports no errors, Install app hands over to the browser, iPhone steps) and an axe scan of Account with the section shown.
