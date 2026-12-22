# MathQuest — Design (Phase 1)

**Date:** 2026-12-18 · **Source of requirements:** `docs/reference/original-spec-es.md` (Spanish, v1.0). That spec stays the single source of product requirements; section numbers below (§) refer to it. This document records the decisions taken on top of it and every deviation.

## 1. Intent

Build a real, persistent, installable web app (PWA) that the student (1st year ESO, IB MYP) opens daily on iPad, phone or laptop, without an adult. It must detect *why* she is wrong (tagged misconceptions), teach the fix, make her prove it with new numbers, and measure three independent dimensions: **fluency, mastery, transfer**. Success = sustained accuracy gains on unseen items, lower time per correct answer at comparable difficulty, recovered weak concepts.

Delivery: **all of Phase 1 (§12) in one pass**, deployable on Vercel at **zero cost**, deployable by the builder from the CLI.

## 2. Goals, non-goals, anti-goals

**Goals:** everything in §12 Phase 1 and the acceptance criteria §13 (AC-01..AC-17), adapted by the decisions below.

**Non-goals (Phase 1):** Phase 2 items (§12 Phase 2); content for optional extensions (percentages, proportionality, linear equations, repeating decimals) — the extension flags exist in settings data but are **not shown in the UI** until content exists (no non-functional toggles); AI/LLM of any kind; handwriting; push notifications; native app.

**Anti-goals (failure even if it "works"):** progress only in localStorage; answers/solutions/seeds leaking in question payloads; XP or records forgeable from the client; buttons that do nothing; demo data mixed with real data; public rankings or any data visible across families; timers on first explanations; punishing UI for errors; copying any commercial app's look.

## 3. Constraints

- Zero recurring cost: Vercel Hobby + Neon Free.
- No email delivery available (owner decision). No paid APIs.
- iOS home-screen PWAs have their own cookie jar → login must happen inside the app (no out-of-app links needed to complete login).
- Serverless: no in-memory state between requests, no local disk.
- Vercel CLI is currently logged out; owner must run `vercel login` before deploy.

## 4. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **Neon Postgres (Vercel Marketplace, free) + in-app auth** | Never pauses, CLI-provisionable (`vercel integration add neon`, `accept-terms --yes` supported). We own auth code and enforce authorization in a server access layer instead of RLS. | **Chosen** by owner. |
| Supabase free (Auth + RLS) | RLS for free, but project pauses after 7 idle days (school holidays = outage), default SMTP only reaches team members, marketplace setup needs browser. | Rejected. |
| Magic links / emailed codes | Need a free sender (Gmail app password / Resend + domain); magic links also break inside the iOS installed PWA. | Rejected: owner wants no email. |

## 5. Decisions (owner-decided unless marked *builder call*)

### 5.1 Language and notation
- **All UI, content, docs, README, code comments in English.**
- **Decimal comma for display** (2,35; 0,09 < 0,099). Lists of decimals use `;` as separator. Input accepts both `,` and `.` as decimal separator (AC-04: `0,84`, `.84`, `0.840` equivalent; `0,84.0` rejected; thousands separators rejected).
- Terminology in English: GCD / LCM (not MCD/MCM), "irreducible fraction", "remainder", etc. Currency €, units metric. Word problems written in English with parameterized singular/plural.
- Error tags keep the §4.3 codes (e.g. `CON_FRAC_ADD_DEN`), skill IDs keep the §4/§4.1 roots (`NAT`, `INT`, `ORD`, `DIV`, `POW`, `FRA`, `DEC`, `PAT`, `APP`, `COM`).

### 5.2 Authentication (owner: "add emails manually, something simple")
- **Email = username; password login. No email is ever sent.**
- **Guardian bootstrap:** CLI script `npm run create-guardian -- --email x@y` (run by the builder against the target DB) creates family + guardian user and prints a **one-time setup link** (token 32 bytes random, stored as SHA-256 hash, expires 72 h, single use) where the guardian sets a password.
- **Student account:** guardian enters the student's email + alias in the guardian panel → app shows a one-time setup link (same token rules) to hand over in person / message. Student opens it (inside the installed PWA or browser), sets a password, picks an original avatar. Student never needs to receive email.
- **Password reset:** guardian generates a new one-time link from the panel; guardian's own reset via the CLI script (`npm run reset-guardian`).
- Passwords: `scrypt` (Node `crypto`), per-user salt, min length 8, rate-limited login (per email + per IP, stored in DB).
- Sessions: random 32-byte token in `httpOnly; Secure; SameSite=Lax` cookie, hash stored in `auth_sessions`, 180-day sliding expiry, revocable (guardian can sign the student out of all devices). Mutations protected by SameSite=Lax + Origin/Host check (CSRF).
- One signed-in user per browser. Guardian and student are separate accounts. **Guardian area requires guardian role and re-entering the guardian password for destructive actions** (delete profile, export, reset diagnostic) within the last 10 minutes.
- Multiple student profiles per family supported (§2), fully independent.
- *Builder call:* no passkeys in Phase 1.

### 5.3 Stack (*builder call*, consistent with §10)
- Next.js (App Router, Node runtime for API routes) + TypeScript strict + React + Tailwind CSS.
- PostgreSQL via `pg` (node-postgres) against Neon pooled endpoint in prod, Docker Postgres locally and in tests. Plain SQL migrations in `db/migrations/NNN_*.sql` with a small runner (`npm run db:migrate`) and a `schema_migrations` table.
- Validation with `zod`. No ORM.
- Math rendering: own small math AST → **MathML** renderer (vertical fractions, superscripts, roots), with `aria-label` spoken text fallback. No KaTeX.
- Tests: Vitest (unit, property with 1,000 seeds per family/level, integration against Docker Postgres), Playwright e2e (Chromium + WebKit, mobile viewports 375 px, iPad 768/1024).
- No external trackers, fonts served locally/system stack.

### 5.4 Authorization model (replaces RLS)
- Every route handler resolves `actor` from the session cookie; never trusts a profileId/familyId from the client.
- Access layer `src/server/access.ts`: `requireStudent()` → own profile only; `requireGuardianOf(profileId)` → profile must be in guardian's family. All repository functions take the resolved `actor`/`profileId` and include it in the `WHERE` clause.
- `exercises.private_json` is only read inside grading/review services; review endpoint only after the item is answered or session finished.
- Cross-family integration tests (two families) cover AC-12.

### 5.5 Engine (as §5, §6 — no deviations except noted)
- Exact arithmetic: `Rational` over BigInt, normalized. Decimal parsing from string (§5.2).
- One generator per family (§4.1 table = minimum family list; every micro-skill in §4 table gets a stable `skill_id` and at least one generator family). Seeded PRNG (server-side crypto seed, persisted with instance + `content_version`). Fingerprint = template + normalized params; 30-day no-repeat window; no repeated numbers in a session.
- Grading types per §5.1 `AnswerSpec` (number with format requirement, order, choice, quotientRemainder, factorization, expression with bounded AST parser for `linearN`/`quadraticN`/`monomial`, steps).
- Misconception detection by computing candidate wrong answers per error signature (§4.3); multiple matching hypotheses → record candidates, assert none.
- Adaptive rules, spacing, session selector, speed rules exactly as §6 (Beta(2,2) smoothing, 10 evidences / 9 of 10 / 2 days / variant template for level-up, ≤2 of 5 → downshift, intervals 1/3/7/14/30, 50/25/15/10 mix, priority weights 0.45/0.30/0.15/0.10).
- Diagnostic: 24 items with the §6.1 distribution.
- Remediation micro-lessons: per error tag, a short visual explanation (rendered SVG/HTML: fraction bars, number line, place-value table, decimal alignment) + guided isomorphic exercise.

### 5.6 Gamification, exams, dashboards
As §7, §8, §9 with no deviations. Exam templates: diagnostic 15 min, unit test 25 min, term exam 45 min (§8.1 is a fixture that must total exactly 10.0). Free-text justification fields optional and marked "pending review" for the guardian; never auto-graded.

### 5.7 Time
- All timestamps UTC; civil dates derived with `Intl.DateTimeFormat` in the family/profile timezone (default `Europe/Madrid`). Timezone change effective from the next local day. Week = Monday–Sunday in the group timezone.

### 5.8 Offline / PWA
- Manifest with original icons 192/512, standalone. Service worker caches only the static shell + `offline.html`; never API responses.
- IndexedDB outbox (`client_outbox`) keyed by current user id: presented question, draft, pending submissions with idempotency keys; "pending sync" state; no correctness/XP shown until server confirms; cleared on logout.
- "Add to Home Screen" instructions page for iPad/iPhone.

### 5.9 Environments and deploy
- Local: Docker Postgres (`docker compose up db`), `.env.local`.
- Production: Vercel project + Neon Free via Marketplace (`DATABASE_URL` injected). Preview deployments use a separate Neon branch/database (`DATABASE_URL` scoped to Preview) — *builder call*; if the free plan integration cannot scope a second DB automatically, create a `preview` branch in Neon and set the Preview env var manually.
- Migrations run by the builder via `npm run db:migrate` against each env (not in the Vercel build step).
- No seeded child account in production. Local seed script creates synthetic families only (`npm run db:seed:dev`), refusing to run when `NODE_ENV=production` or when the DB URL host is the production host.

### 5.10 Visual identity
Original "island exploration map" theme; indigo, turquoise, cream, coral; original robot-explorer mascot drawn as inline SVG; not childish. Correct/incorrect shown with icon + text + color. Sound off by default; respects `prefers-reduced-motion`; adjustable text size; AA contrast. Bottom tab bar: Today / Train / Challenges / Progress; profile & settings in header. On-screen numeric keypad (≥44×44 px keys: digits, `,`, `.`, `−`, fraction bar, backspace, confirm) plus physical keyboard; no drag-only interactions (up/down buttons for ordering).

## 5.11 Calls settled after builder review (*builder calls*)
- **Catalogue granularity:** one `skill_id` per micro-skill in the §4 table (~85 skills, e.g. `DEC.divdec`, `INT.dblneg`). Generator families (~60) map to 1..n skills; every skill has ≥1 family; the §4.1 families are the minimum and their examples are fixtures. Each family: L1–L4 variants where meaningful (min L1–L3), distractors from error signatures, worked steps, 1,000-seed tests per available level.
- **APP/COM content without LLM:** COM "first error" items are generated by taking a correct step chain and injecting one known misconception (from the §4.3 catalogue) at a chosen step; the student picks the wrong line, the correct value, and a reason from a fixed reason catalogue (correct reason + reasons from sibling misconceptions). APP: the six §4.2 problem templates plus ≥4 more (unit conversion, sharing, discount-free price comparison, change), each with parameterized English templates, irrelevant data, and graded steps. Micro-lessons: one visual lesson per conceptual tag (`CON_*`); `READ_*`/`COM_*` tags share the universal problem-solving-system lesson; `CAL_ARITHMETIC` gets a check-by-inverse lesson.
- **Exams:** fixed blueprints (data fixtures) per template — diagnostic (15 min), unit tests per unit (25 min; §8 decimal and fraction controls as given, others built the same way), term exam (45 min, §8.1 matrix). Each blueprint lists slots (criterion, skill, difficulty, points) summing to exactly 10.0; slots are filled by generators with fresh seeds; guardian picks blueprint + units (term exam drops slots of disabled units and rescales by fixed per-criterion weights, tested to total 10.0). No solver.
- **Expiry while offline:** server finalizes at deadline with the last server-saved answer per part. Answers arriving after the deadline are stored as `late` (visible in review, not scored, not ranked). Practice attempts arriving late are graded normally.
- **Accounts:** a user belongs to exactly one family; email unique globally; deleting a profile hard-deletes the user, frees the email.
- **Reset diagnostic:** creates a new baseline; the next diagnostic recalibrates `skill_state` levels; attempts history remains.
- **Retention:** daily Vercel Cron (allowed on Hobby) purges attempt detail older than the family's retention setting (default 12 months), keeping aggregates.
- **Leaderboard:** hidden when the family has fewer than 2 opted-in students; "me vs me" records always shown.
- **Latency:** Neon cold starts can exceed 500 ms on the first request after idle; UI shows a pending state; documented as a known limit.

## 6. Known limits to report honestly
- AC-16 (real Safari on iPad/iPhone) requires the owner's devices; builder verifies with WebKit emulation only and marks AC-16 "pending manual".
- AC-17 production deploy requires `vercel login` by the owner; until then, report as not deployed.
- No legal certification claims regarding minors' privacy.

## 7. Left to the builder
Generator internals and parameter ranges within §5.3 constraints; exact copy/wording; mascot and island art; component structure; rate-limit thresholds; achievement and rank names (original); file layout within the §10.1 skeleton.
