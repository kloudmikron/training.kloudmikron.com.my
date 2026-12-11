# 0015 · Design system: Sage + Amber, dark mode by device with a manual switch

Date: 2026-12-12 · Status: accepted

## Context
The app used the default shadcn/ui zinc theme. The owner chose the look from two mood boards
("Calm Kit" sage palette, "Amber Interface" warm accent), liked Inter and the simplicity, and
asked that the web app work in dark mode.

## Decision
- **Palette:** sage is the primary colour; amber is a rare highlight (flags, at most one call
  to action per screen). Full token table in `docs/DESIGN.md`.
- **Accessibility over exact mood-board values:** sage darkened from `#6B7F6E` (4.30:1 with
  white) to `#4F6654` (6.25:1). Dark mode uses light sage/apricot fills with dark text.
  `tests/contrast.test.ts` enforces AA for every pair in both themes.
- **Font:** Inter variable, self-hosted from npm (`@fontsource-variable/inter`), so no request
  to a font CDN (privacy rule).
- **Dark mode:** follows the device by default; a footer switch offers Match device / Light /
  Dark. The choice is kept in `localStorage` on the device only and applied before first paint.

## Defaults I chose (owner said "go" on the draft)
- Sage main + amber highlight, rather than one palette.
- Device setting plus a manual switch, rather than a switch only.

## Consequences
- Every new colour must be added to all three theme blocks and to the contrast test.
- axe tests run in light, dark, and a forced theme opposite to the device.
