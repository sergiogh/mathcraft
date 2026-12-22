# MathQuest

An installable, adaptive maths-training web app for one family. It covers the Year 7 / 1.º ESO (IB MYP 1) programme: whole numbers, integers, order of operations, divisibility, powers and roots, fractions, decimals, patterns, problem solving and reasoning.

- **Student app:** daily mission, practice by island, mistakes lab, sprints against your own best, exam-style papers graded on criteria A–D, progress and review.
- **Guardian console:** add students with a one-time link, reports down to each answer, alerts, assignments, notes, settings, export, delete.
- **Every exercise is generated and graded on the server** with exact rational arithmetic. The browser never receives answers, solutions, hints, seeds or error signatures before an answer is submitted.
- **Free to run:** Vercel Hobby + Neon Free. No LLM, no paid API, no trackers, no email sending.

Decisions and trade-offs: [`docs/decisions.md`](docs/decisions.md). Acceptance status: [`docs/acceptance.md`](docs/acceptance.md). Design: [`docs/superpowers/specs/2026-12-18-mathquest-design.md`](docs/superpowers/specs/2026-12-18-mathquest-design.md).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · PostgreSQL 16 via `pg` · zod · Vitest · Playwright + axe.

## Local setup

Requirements: Node 20+, Docker.

```bash
npm install
docker compose up -d db          # Postgres 16 on localhost:5433 (also creates mathquest_test and mathquest_e2e)
cp .env.example .env.local       # then edit CRON_SECRET
npm run db:migrate               # applies db/migrations and syncs the skill and challenge catalogues
npm run db:seed:dev              # optional: two synthetic families, password dev-password-123 (local DB only)
npm run dev                      # http://localhost:3000
```

### Environment

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | all | Postgres connection string (Neon pooled URL in production) |
| `DATABASE_URL_TEST` | local | Database used by integration tests (wiped on every run) |
| `APP_URL` | all | Public base URL, used to build setup links |
| `CRON_SECRET` | production | Bearer secret Vercel Cron sends to `/api/cron/retention` |
| `E2E_TEST_HOOKS` | e2e only | Enables `/api/test/*`. Ignored on Vercel and in production builds. Never set it in production. |

No variable is exposed to the browser except `NEXT_PUBLIC_ENABLE_SW`, an e2e-only switch for the service worker in dev.

## Accounts

There are no public sign-ups and no emails.

1. **Create the guardian** (once, from a terminal with `DATABASE_URL` and `APP_URL` set):
   ```bash
   npm run create-guardian -- --email you@example.com --tz Europe/Madrid
   ```
   It prints a one-time link (72 hours). Open it and choose a password.
2. **Add a student** in the guardian console (**Family → Add a student**). Copy the setup link and give it to the student. It works once and expires in 72 hours. A new link can be generated in **Settings → New setup / reset link**.
3. **Guardian forgot the password:** `npm run reset-guardian -- --email you@example.com` prints a reset link and invalidates previous links.

## Tests for the guardian

The guardian console has a **Tests** tab:

- **Preview** any paper (built-in or your own) with answers and worked solutions. Bank questions are regenerated per sample; nothing is stored.
- **Take it yourself**, or use **Practice** in the top bar. Your sessions run in a private practice profile, created on first use. It never appears in the family list, reports, assignments or the family board.
- **Assign** a paper from **Assignments → An exam paper**, timed or untimed. The timer you choose is binding. Finishing the exam marks the assignment done.
- **New paper**: combine question-bank blocks (skill, level, how many, criterion A–D, points) with **your own questions**. Points are rescaled to exactly 10. Max 30 questions.
- **Your questions**: fixed-answer questions (number/fraction with a required form, or 2–6 options with one correct) and an optional worked solution. **Check** grades a sample input with the real grader before you save. Removing a question hides it from new papers; finished exams keep reviewing it.

## Tests

```bash
npm run lint
npm run typecheck
npm test            # unit + property tests (≥ 1000 seeds per family and level)
npm run test:int    # integration tests against DATABASE_URL_TEST (route handlers + real Postgres)
npm run build
npm run test:e2e    # Playwright: Chromium + WebKit iPad; starts its own dev server on :3100 against mathquest_e2e
```

## Deploy (Vercel + Neon, free)

```bash
npm i -g vercel
vercel login
vercel link                                   # create or link the project
vercel integration add neon                   # Neon Free via the Vercel Marketplace; injects DATABASE_URL
vercel env add APP_URL production             # e.g. https://mathquest-yourname.vercel.app
vercel env add CRON_SECRET production         # long random string: openssl rand -base64 32
vercel env pull .env.production.local --environment=production
DATABASE_URL=$(grep ^DATABASE_URL= .env.production.local | cut -d= -f2- | tr -d '"') npm run db:migrate
vercel deploy --prod
DATABASE_URL=... APP_URL=https://... npm run create-guardian -- --email you@example.com
rm .env.production.local
```

Migrations are run by hand against each environment, never in the build step. `vercel.json` schedules the daily retention job (`/api/cron/retention`, 03:17 UTC). It deletes answer-level detail older than the family's retention setting (default 12 months) and keeps aggregates.

## Limits (Phase 1)

- One family per deployment is the intended use. The data model supports several isolated families.
- No email: lost student passwords are reset by the guardian with a new link.
- Rate limits live in Postgres (login 10 per email per 15 min, 30 per IP; 120 answers per minute).
- The CSP allows inline scripts (App Router requirement without nonces); no third-party origins are allowed.
- Real-device testing on Safari for iPad and iPhone (AC-16) is manual; automated runs use WebKit emulation.
- Vercel Hobby cron runs at most daily; Neon Free has storage and compute-hour caps, far above one family's use.

## Project layout

```
app/                 routes: (public) login/setup/install, (student), (guardian), api/v1, api/cron
src/math/            exact rationals, parsing, formatting
src/engine/          exercise families, grading, diagnosis, adaptivity, spacing, streaks, exams
src/curriculum/      skills, units, challenges, avatars
src/server/          db, auth, access control, services (sessions, attempts, exams, guardian, export)
src/ui/, src/client/ components, outbox, preferences
db/migrations/       plain SQL, applied in order by npm run db:migrate
tests/               unit, property, integration, e2e
```

## Language

Everything a learner or guardian sees is Spanish, the language maths is taught in at school. Terms follow `docs/glosario.md`; `tests/unit/spanish.test.ts` fails on leftover English. Code, comments, logs and developer docs stay English.
