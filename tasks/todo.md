# Todo

Plan: docs/superpowers/plans/2026-12-18-mathquest-phase1.md (tasks 1-25). Progress ledger: .superpowers/sdd/.../progress.md

## Review (Phase 1, tasks 1–24)

- All of Phase 1 is implemented: engine, curriculum, server, student app, guardian console, PWA, hardening.
- Pipeline green on 2026-12-18: lint, typecheck, 520 unit/property, 55 integration, build, 15 e2e (Chromium + WebKit iPad).
- Acceptance table: `docs/acceptance.md`. AC-16 needs real devices; AC-17 needs the Vercel deploy (Task 25).
- Every builder call is listed with its cost in `docs/decisions.md`.
- Final whole-branch review done; 7 findings fixed with failing-first tests, 9 minors deferred (docs/decisions.md).
- Deployed (Task 25): https://<your-app>.vercel.app on Vercel Hobby + Neon Free; guardian account created, setup link handed to the owner.
- Open: AC-16 on real iPad/iPhone Safari (owner).

## Guardian tests (branch guardian-tests)

Plan: guardian tests (local plan, not in the repo)

- [x] Sandbox practice profile (migration 006, users.sandbox_profile_id, access + isolation)
- [x] Custom questions and papers (engine + service + API), exam resolution, 409 on a different open paper
- [x] Paper assignments with binding timer; finish marks done (started after, timed if required)
- [x] Guardian pages: Tests, preview, builder, questions, Practice; student Today/Challenges/banner
- [x] Tests: unit, integration, e2e with axe; full pipeline green
- [x] Fresh review findings addressed (2 Important + 1 Minor fixed, 1 Minor deferred)
- [x] Migrate Neon production (006), deploy, smoke test, merge to main (live 2026-12-18)

## Spanish (branch espanol)

- [x] Glossary `docs/glosario.md` and guard test (RED first)
- [x] Generators, catalogue, feedback, server messages, student + guardian UI, PWA
- [x] Existing unit/integration/e2e assertions updated; CATALOG_VERSION 2
- [x] Full pipeline green (533 unit/property, 67 integration, 18 e2e)
- [x] Production migrate (names synced), deploy, smoke test, merge to main (live 2026-12-21)

## School style, refuerzo, cálculo rápido (branch estilo-colegio)

- [x] Notation · and :, solution-key style (Resultado, Ojo)
- [x] Generator gaps from the pupil's exams (POW, DIV, FRA, COM, INT, PAT, APP)
- [x] Exams: levels 0–8 per criterion; term exam mirrors the summative
- [x] Refuerzo list (008), selector reservation, guardian UI
- [x] Cálculo rápido unit (007), daily quick warm-up, new sprints
- [x] Fresh review; 1 finding fixed; full pipeline green
- [x] Production migrate (007, 008) + deploy + smoke, merge (live 2026-12-21)
- [ ] Load the refuerzo list for the student (owner)

## Pistas graduadas (branch pistas)

Plan: docs/superpowers/plans/2026-12-22-pistas.md

- [x] Engine: hint ladder (hints + masked worked steps) and cost policy
- [x] Server: hint route returns label/kind/next cost; attempts use graded cost
- [x] Player: free first hint, paid steps, mastery note; e2e
- [x] Full pipeline green
