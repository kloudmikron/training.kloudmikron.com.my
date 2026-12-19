# Design system: Sage + Amber

Decision 0015 · 2026-12-12. Calm, simple and focused: the screen should feel quiet so the
learner can think about the question. Inspired by the owner's "Calm Kit" and "Amber Interface"
mood boards; values adjusted to meet WCAG 2.2 AA.

Source of truth for values: `src/web/styles.css`. `tests/contrast.test.ts` checks every text
and control pair below in both themes, so a value that drops under AA fails `npm test`.

## Principles
- **Few buttons per screen.** Each screen has one job and at most three actions in view.
  Everything else (topics, settings, rules, the question list) folds away behind a toggle.
- **Focus screens hide the menu.** A study session and an exam attempt show only the task and
  their own way out ("Back to decks", "Back to exams").
- **One colour does the work.** Sage marks the main action, selection and correct answers.
- **Amber is rare.** Only flagged questions and, at most, one call to action per screen.
- **Colour never carries meaning alone.** Correct, wrong and flagged always also have text or an icon.
- **Plenty of space, few lines.** Soft cards, light borders, almost no shadow.

## Type
- Inter (variable, self-hosted via `@fontsource-variable/inter`, no font CDN). Weights 300–600.
- Body 16 px (`text-base`), small 14 px; headings 600; never below 14 px for content.
- Section labels: small uppercase with wide letter spacing (`text-xs uppercase tracking-[0.2em]`).
- Numbers that change (timer, navigator): `tabular-nums`.
- Brand word: always "kloudmikron", lowercase, in the monospace font (`font-mono`). Render it through `WithBrand` (`src/web/components/Brand.tsx`); email addresses and domains stay as they are.

## Colour roles
| Token | Light | Dark | Use |
|---|---|---|---|
| `background` | `#F7F3ED` ivory | `#161816` warm charcoal | Page |
| `card` | `#FFFDF9` | `#1F2220` | Cards, inputs, outline buttons |
| `muted` | `#EFE9E0` | `#262A27` | Quiet panels |
| `foreground` | `#1F2420` | `#ECE8E1` | Text |
| `muted-foreground` | `#5C6660` | `#A9B0A9` | Secondary text |
| `primary` / `-foreground` | `#4F6654` / white | `#9DB5A0` / `#161816` | Main buttons, selected, correct |
| `accent` / `-foreground` | `#E4EAE3` mist | `#26302A` | Hover and selected fills |
| `highlight` / `-foreground` | `#B4481A` amber / white | `#F0A06A` apricot / `#161816` | Flags, one CTA |
| `highlight-soft` | `#FBE6D6` | `#3A2619` | Flagged-button fill |
| `destructive` | `#A8322D` brick | `#F08A7E` coral | Wrong answers, delete |
| `destructive-soft` | `#F6DEDA` | `#3A1F1C` | Error panel fill |
| `border` | `#E4DED4` | `#2E322F` | Decorative dividers only |
| `input` | `#7A827B` | `#7D857E` | Control borders (3:1) |
| `ring` | `#2F5A8A` | `#8AB4E8` | Focus outline |

The mood board's sage `#6B7F6E` gives white text only 4.30:1, so the primary is darkened to
`#4F6654` (6.25:1). In dark mode, filled buttons use light sage or apricot with dark text.

## Shape and components
- Radius 14 px (`--radius`); buttons are pills (`rounded-full`), cards `rounded-lg`/`rounded-xl`.
- Buttons: `default` (sage), `outline` (card fill, input border), `highlight` (amber, one per
  screen at most), `destructive`, `link`. Minimum height 44 px.
- Focus: 2 px `ring` outline with 2 px offset on every interactive element.
- Selected answer: `border-primary bg-accent`. Flagged: amber border and soft amber fill.

## Screens
| Screen | Actions in view |
|---|---|
| Flash cards home | **Start studying** (or **Continue** / End session). No deck pickers (decision 0025). Card settings live on Account (#58), including Services to study checkboxes, all ticked by default |
| Flash card, question side | **Not yet**, **Got it** below the card at all times; "Tap to flip" sits inside the card. Header is only a back-arrow icon |
| Flash card, answer side | **Not yet**, **Got it** (keys 1, 2; swipe left/right). The card shows only the answer; tap it again for only the question |
| Exams home | **Start mock exam**; domain drill form. Folded: How it works |
| Exam question | Answer tiles, Flag, **Previous**, **Next** (Review on the last question and in the question list) |

## Mobile
- The study screen is one screen tall with no page scrolling; card text has one fixed size for question and answer, and a long card scrolls inside itself (decision 0021).
- Rows with a button: text takes `min-w-0 flex-1`, the button `shrink-0`; pickers are `w-full min-w-0`.
- Under 640 px the main menu is a bottom tab bar with icons (Flash cards, Exams, Account).
- Installed app (decision 0020): icon is the "KM" monogram on sage with an amber bar. The header, study screen and tab bar pad for the notch and home bar (`env(safe-area-inset-*)`). "Install app" lives only on Account.
- Primary actions are 56 px tall and full width; the card and exam actions stick to the bottom
  of the screen, within thumb reach, above the phone's home bar (`safe-area-inset-bottom`).
- Answer options are 56 px+ tiles with a 24 px radius; cards use a 24 px radius.
- The tagline and long intros are hidden on phones.

## Dark mode
- Follows the device (`prefers-color-scheme`) by default.
- Theme switch in Account settings: icon-only Match device / Light / Dark (44 px targets,
  text names for screen readers and as tooltips). Signed-out visitors follow the device. Choice stored in `localStorage` on this device
  only, never sent to the server, applied before first paint by a small script in `index.html`.
- `<html data-theme="light|dark">` overrides the device; no attribute means follow the device.

## Adding or changing a colour
1. Change it in all three theme blocks of `styles.css` (light, device dark, forced dark).
2. Add any new text/background pair to `tests/contrast.test.ts`.
3. Run `npm test` and `npm run test:a11y` (axe runs in both themes).
