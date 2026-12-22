# Acceptance status — Phase 1

Verified on 2026-12-18 with `npm run lint && npm run typecheck && npm test && npm run test:int && npm run build && npm run test:e2e` (all green: 520 unit/property, 55 integration, 15 e2e passed / 7 project-skipped; re-run after the final-review fix pass) and a fresh `db:migrate` from an empty database (all five migrations applied, re-run idempotent).

| AC | Status | Evidence |
|---|---|---|
| AC-01 Responsive 375 / iPad / desktop, keyboard, screen reader | **Pass (automated)** | `tests/e2e/shell.spec.ts` (375 px no horizontal scroll, keyboard navigation, axe no serious/critical), `player.spec.ts` (iPad WebKit landscape, phone keypad), axe checks on Progress, Challenges, exam, guardian pages |
| AC-02 Progress survives a device change | **Pass** | `tests/integration/sessions.test.ts` "AC-02" |
| AC-03 Idempotent submissions | **Pass** | `tests/integration/sessions.test.ts` "AC-03" |
| AC-04 Decimal input equivalences, exact grading | **Pass** | `tests/unit/parse.test.ts`, `tests/unit/grading.test.ts` (0,84 ≡ .84 ≡ 0.840; 0,84.0 rejected; 4,2÷0,06 = 70; 0,375 → 3/8; 6/8 "reduce") |
| AC-05 ≥ 1000 seeds per family/level; §4 fixtures | **Pass** | `tests/property/*`, `tests/unit/fixtures.test.ts` |
| AC-06 Misconception diagnosis, different remediation, no mastery from guided answers | **Pass** | `tests/integration/sessions.test.ts` "AC-06", `tests/e2e/player.spec.ts` |
| AC-07 Level up / remediation / spaced review | **Pass** | `tests/unit/adaptive.test.ts` "AC-07" |
| AC-08 Fluency with minimum evidence, no records from guessing | **Pass** | `tests/unit/gamification.test.ts`, `tests/integration/guardian.test.ts` "AC-08 fluency" |
| AC-09 Sprint 18/2 → 16, 90 %; late answers refused; finish once | **Pass** | `tests/integration/gamification.test.ts` "AC-09", `tests/e2e/flows.spec.ts` sprint with fake clock |
| AC-10 Civil-day streaks, DST, freeze, Monday weeks | **Pass** | `tests/unit/time.test.ts`, `tests/unit/gamification.test.ts` "AC-10" |
| AC-11 Exam totals exactly 10,0; no help during; drafts; A–D rubric | **Pass** | `tests/integration/exams.test.ts` "AC-11", `tests/e2e/flows.spec.ts` exam drafts → reload → submit |
| AC-12 Cross-family isolation, no guardian access for students, no forged XP | **Pass** | `tests/integration/security.test.ts` |
| AC-13 Offline answer processed exactly once | **Pass** | `tests/e2e/pwa.spec.ts` "AC-13", `tests/unit/outbox.test.ts`; expired sessions refuse answers (`gamification.test.ts`) |
| AC-14 Opt-out ranking, strict scope filters, deterministic ties | **Pass** | `tests/integration/gamification.test.ts` "AC-14", `tests/unit/gamification.test.ts` |
| AC-15 Export, inspect an error, delete; access denied afterwards | **Pass** | `tests/integration/guardian.test.ts` "AC-15", `tests/e2e/guardian.spec.ts` |
| AC-16 Installed PWA on real iPad/iPhone Safari | **Pending manual** | Needs the owner's devices. Automated: WebKit iPad emulation, manifest + icons + SW checks (`pwa.spec.ts`), no private payload cached. Checklist in README → Limits. |
| AC-17 Green pipeline, migrations from zero, preview + production | **Pass (production)** | Pipeline green; migrations from zero locally and on Neon production; deployed to https://<your-app>.vercel.app and verified live (pages, auth against the DB, CSRF 403, cron 401 without secret, test hooks 404, security headers, manifest/SW/icons, browser login under CSP). No secrets in the repo or in client bundles. Preview deployments have no database connected yet (by design). |

## Guardian tests (2026-12-18)

Pipeline re-run green on branch `guardian-tests` after the review fixes: lint, typecheck, 527 unit/property, 67 integration, build, 18 e2e passed / 7 project-skipped.

| Requirement | Status | Evidence |
|---|---|---|
| Guardian takes every test, results kept private | **Pass** | `tests/integration/papers.test.ts` "guardian sandbox" (created once; absent from profiles, report, delete, assignments, family board); `tests/e2e/guardian-tests.spec.ts` "practises a built-in paper privately" |
| Guardian assigns exam papers; timer binding | **Pass** | `papers.test.ts` "assigned papers" (client `timed:false` ignored, finish marks done, earlier untimed exam cannot complete a timed assignment) |
| Preview papers with answers | **Pass** | `guardian-tests.spec.ts` (answer and worked solution visible, axe) |
| Create papers from bank blocks + own questions | **Pass** | `tests/unit/custom.test.ts` (no answer in public payload, fresh shuffled choice ids, equivalent number forms, required form, limits, rescale to exactly 10); `papers.test.ts` (exact 10 with A–D, cross-family 404, student 403, archived question still reviews) |

## Spanish (2026-12-21)

- Guard test `tests/unit/spanish.test.ts`: every family × level × variant × 20 seeds, the catalogue, feedback copy, server messages and UI source contain no English words; `lang="es"` in layout, manifest and offline page.
- Pipeline green: lint, typecheck, 533 unit/property, 67 integration, build, 18 e2e.

## School style, refuerzo, cálculo rápido (2026-12-21)

- Guards: no × or ÷ in anything a learner reads; every worked solution has "Resultado:"; every lesson has an "Ojo:" line.
- Exams: levels 0–8 per criterion (unit tests at 0, 9, 10, 67, 76, 77, 79, 80); term exam mirrors the school summative.
- Refuerzo: API isolation (student 403, other family 404, sandbox 404), ≥ 30 % of mission blocks, cascade on delete.
- Cálculo rápido: ARI unit with 10 skills, every mission opens with 6 quick items (2 in a short mission).
- Pipeline green: lint, typecheck, 675 unit/property, 73 integration, build, 18 e2e.
