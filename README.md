# training-kloudmikron-com-my

Exam simulator and spaced-repetition flash cards for AWS certification study. The first exam is SAA-C03.

> Independent study tool. Not affiliated with, endorsed by or sponsored by Amazon Web Services. AWS and related marks are trademarks of Amazon.com, Inc. or its affiliates.

- No pass guarantee, and no prediction of official scores. Any scaled score shown is labelled **Estimated**.
- All questions and cards are original, written from public AWS documentation. No AWS logos, certification badges or exam branding.

## App commands
| Command | What it does |
| --- | --- |
| `npm run db:migrate:local` | Applies D1 migrations to the local database. |
| `npm run dev` | Dev server at http://localhost:5173. Sign-in codes appear in the terminal (no email is sent locally). |
| `npm run build` | Builds the Worker and the SPA into `dist/`. |
| `npm test` | Unit, content and API tests (Vitest). |
| `npm run test:e2e` | Playwright on desktop and mobile, on a fresh local database (port 5174). |
| `npm run test:a11y` | axe WCAG 2.2 AA scans, light and dark. |

First run: `npm install`, `npx playwright install chromium`, `npm run db:migrate:local`, `npm run dev`.

## Content commands
| Command | What it does |
| --- | --- |
| `npm run content:check` | Validates exams, questions and cards: schema, topic ids, services, near-duplicates, source links. Coverage gaps are warnings. |
| `npm run content:check:launch` | Launch gate: coverage minimums, mock-exam mix and difficulty mix become errors. |
| `npm run content:ids` | Issues ids to new coverage topics and keeps `*.ids.json` in step. Never renumbers. |
| `npm run content:nearcopy` | Local only. Similarity scores against the private legacy bank. |
| `npm run content:legacy-stats` | Local only. Aggregate format numbers from the legacy bank. |

Plan: `docs/PLAN-cloudflare.md`. Content rules: `docs/CONTENT_GUIDE.md`. Decisions: `docs/decisions/`.
