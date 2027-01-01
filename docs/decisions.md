# Decisions

Every non-obvious call made while building Phase 1, with what it costs if it turns out wrong. The design spec (`docs/superpowers/specs/2026-12-18-mathquest-design.md`) holds the product-level decisions; this file holds the builder calls.

## Product and platform

- **English UI, decimal comma.** Numbers display as `2,35`; input accepts `,` or `.` as the decimal separator; thousands separators are rejected.
- **Hosting:** Vercel (Hobby) + Neon Postgres (free tier). No other paid service, no LLM, no trackers, no email provider.
- **Auth:** email is the username; passwords hashed with scrypt (N=2^15). No email is ever sent. Guardians are bootstrapped from the CLI (`npm run create-guardian`); students are created by their guardian, who hands over a one-time setup link (72 h, single use, stored as a SHA-256 hash, token carried in the URL fragment so it never reaches server logs).
- **Sessions:** opaque random token in an `HttpOnly; Secure; SameSite=Lax` cookie, sliding expiry, server-side revocation. Sensitive guardian actions require a password typed in the last 10 minutes.
- **CSRF:** every non-GET request must carry a matching `Origin` header.
- **CSP:** `script-src 'self' 'unsafe-inline'` because the App Router streams inline bootstrap scripts and pages are rendered without nonces. No third-party origins are allowed anywhere. Nonce-based CSP is a Phase 2 hardening item (it forces every page to be dynamic).
- **Privacy:** no public rankings; the family board is opt-in per student and needs two or more opted-in members. Logs are structured JSON through `src/server/log.ts`, which redacts answers, inputs, passwords, tokens, cookies and emails.
- **Offline:** the service worker caches only static assets, icons and `offline.html`. It never caches `/api/*` or HTML pages. Answers given offline wait in a per-user IndexedDB outbox with an idempotency key and are sent exactly once.

## Builder rulings (chronological)

- Ruling: execute on branch phase1 in-place (fresh empty repo, no worktree) — repo created this session — low cost.
- Task 6: Ruling: expression canonicalCoefficients stored as RationalJSON[] (spec §5.1 shows string[]) — exact & serializable — low. Ruling: invalid parse (e.g. 0,84.0) is not an attempt; value-right/form-wrong IS an attempt (correct=false, no conceptual tag, message reduce/format_*) — spec §5.2 asks to distinguish form vs value; a question demanding irreducible form isn't satisfied — medium (could feel harsh; revisit if the student complains). Ruling: steps carry-forward encoded as serializable Carry{from,op,operand} — no functions in persisted JSON — low.
- Task 7: Ruling: families = sample(params)+pure build(params) so §4.1 fixtures run on exact spec numbers — low. Ruling: independent check = per-part arithmetic expression in params.check evaluated by the polynomial parser (not generator code); rounding/sqrt checks are literal values — weaker independence for those two — low. Ruling: generic magnitude bound (≤10^6 in rendered math) instead of per-family bounds() — §5.3 limits enforced by construction in sample() — medium. Ruling: fixtures test written after families (harness was RED first) — low.
- Task 8: Ruling: feedbackFor(grade, diagnosis) without exercise arg; worked solution sent separately by attempt service — simpler — low.
- Task 8 (security follow-up): Ruling: public templateId is an opaque hash; real key kept as ExercisePrivate.templateKey for evidence/variants — closes variant-name leaks in DEC.zero, APP.operation, COM.equality — low.
- Task 9: Ruling: time.ts built in Task 9 (needed by spacing) rather than Task 11 — low. Ruling: passing the L3 criterion sets status mastered and keeps L3; L4 offered only as optional challenge — spec says L4 optional — low. Ruling: same-session retry fixed at 3 items (spec 2–4) — deterministic — low.
- Task 11: Ruling: sprint ranking sorts by net score first, then spec tie-breaks (more correct, fewer wrong, earlier) — spec lists tie-breaks only — low.
- Task 12: Ruling: added PAT.investigation, APP.trip and COM.error compare variant for the §8.1 term exam — spec items have no existing family — cost if wrong: extra families in practice pools
- Task 12: Ruling: buildExam keeps APP/COM/PAT slots regardless of enabled units (cross-cutting) and rescales to 10 — cost if wrong: exam includes cross-unit problems
- Task 13: Ruling: users table (role, family_id, profile_id) replaces memberships; review_queue folded into skill_state (spec allows); rational points stored as text — cost if wrong: schema migration later
- Task 14: Ruling: setup links use /setup#<token> (fragment) instead of /setup/[token] — fragment never reaches server logs, meeting "no tokens in logs" — cost if wrong: none functionally; page route differs from plan
- Task 14: Ruling: reauth stored as auth_sessions.reauth_at (migration 002) plus POST /api/v1/auth/reauth — needed for recentAuthAt — cost if wrong: small
- Task 14: Ruling: mutations require a matching Origin header (missing Origin = 403) — strict CSRF; all real browsers send Origin on POST — cost if wrong: very old clients cannot mutate
- Task 14: Ruling: scripts run tsx with --conditions=react-server so server-only modules load from CLI — cost if wrong: none
- Task 15: Ruling: session plans a frozen queue of (skill, family) at creation and materializes exercises 3 ahead; level read from skill_state at materialization — adaptivity within session — cost if wrong: small
- Task 15: Ruling: second attempt on a wrong item requires retry:true (prevents concurrent duplicates being treated as retries); solution withheld while retry available — cost if wrong: UX
- Task 15: Ruling: remediation item inserted next and extends target_count by 1; diagnostic gives no lessons/solutions; mission sprint section runs as separate sprint session — cost if wrong: small
- Task 15: Ruling: 'paused' session state and 'retry'/'review' modes via migration 003 — cost if wrong: none
- Task 16: Ruling: challenge catalogue in code (src/curriculum/challenges.ts), upserted to challenge_definitions by migrate (one row per id+version; durations in scope_json) — cost if wrong: none
- Task 16: Ruling: sprint answers stored as non-independent attempts; no per-answer XP, mastery or remediation; late answers (> deadline+2s) refused and not stored — cost if wrong: late answers not auditable
- Task 16: Ruling: family board requires requester to be opted in (guardians always see it) and uses sharing_opt_in; leaderboard_opt_in column unused — cost if wrong: minor
- Task 16: Ruling: sprint creation requires eligibility (sprintUnlocked) — spec "only for skills already mastered enough" — cost if wrong: the student must practise before first sprint
- Task 17: Ruling: late exam saves are stored (late=true) only for parts with no on-time answer; never overwrite or graded — PK is one row per part — cost if wrong: lost audit of late overwrite attempts
- Task 17: Ruling: exam answers live in exam_answers only, not in attempts — exams do not feed mastery/evidence — cost if wrong: exam evidence not used by adaptivity
- Task 17: Ruling: exam grading uses carry-forward (follow-through) credit on steps; system remediation assignments use the family's first guardian as guardian_id with source='exam' — cost if wrong: small
- Task 17: Ruling: all exam items are choice/number/steps; no free-text, so status is always 'graded' (pending_review unused) — cost if wrong: none in Phase 1
- Task 17/18: Ruling: exam remediation assignments are system-created (guardian_id NULL, source 'exam'), one open per profile — security review finding — cost if wrong: none
- Task 18: Ruling: retention is per family (families.retention_months, default 12); purges exercises (cascade items/attempts/answers) and attempts older than it, keeps sessions summaries, xp, daily_activity, bests, skill_state, exam_results — cost if wrong: less history in guardian report
- Task 18: Ruling: diagnostic finish recalibrates active_level per probed skill (right → ≥ probed level, wrong → ≤ one below) — design §reset diagnostic — cost if wrong: starting levels off by one
- Task 18: Ruling: student-link regeneration is POST /guardian/profiles/[id]/invite (not /guardian/invites) — keeps all profile actions under one access check — cost if wrong: route name only
- Task 18: Ruling: regenerating a student link requires recent guardian re-auth (security review) — cost if wrong: one extra password prompt
- Task 19: Ruling: 12 original avatars (plan said 8); display prefs (text size, motion, sound, keypad) stored per device in localStorage — not academic data — cost if wrong: prefs don't roam
- Task 19: Ruling: e2e runs next dev on :3100 against a separate mathquest_e2e DB seeded by scripts/e2e-seed.ts (refuses non-*_e2e DBs) — cost if wrong: none
- Task 19: Ruling: darker teal/coral for white-on-colour buttons to pass WCAG AA contrast — cost if wrong: none
- Task 19/20: Ruling: logout fails closed (only 2xx = signed out); server revokes then clears cookie — 3 security-review iterations — cost if wrong: offline users cannot sign out until online (message shown)
- Task 20: Ruling: on-screen keypad shown only on coarse pointer or ≤ 820 px, hidden after physical typing; "Easier one?" is informational because the server already lowers the next item's level after 3 wrong — cost if wrong: UX
- Task 20: Ruling: e2e answers come from /api/test/* hooks, enabled only with E2E_TEST_HOOKS=1, outside Vercel and outside production builds — cost if wrong: none (404 otherwise)
- Task 21: Ruling: unknown top-level body keys rejected centrally in ctx.body (z.ZodObject → .strict()) — AC-12 requires forged fields (earnedXp/profileId) to fail; AttemptBody was silently stripping them — cost if wrong: a future client sending an extra key gets 400 instead of being ignored.
- Task 21: Ruling: exam scratchpad is in-memory only (not saved, labelled so) — no answer-adjacent free text stored server-side; simplest privacy story — cost if wrong: scratch work lost on reload.
- Task 21: Ruling: diagnostic "skip" = the card stays optional on Today and every other action works; the optional end-of-diagnostic confidence question is not built — spec marks it optional — cost if wrong: one extra screen later.
- Task 21: Ruling: progress "evolution chart" plots independent accuracy per finished session (last 20) with a table alternative — no mastery-over-time history is stored in Phase 1 — cost if wrong: needs a daily mastery snapshot table.
- Task 22: Ruling: delete always asks for the password in the same form (reauth + DELETE), even inside the 10-minute window; export/invite/reset use the reauth-on-demand dialog — spec asks for typed alias + password for delete; other sensitive actions follow the recent-auth rule — cost if wrong: one extra password prompt.
- Task 22: Ruling: fixed setup page reading the token twice under dev StrictMode (first run stripped the hash) — found by guardian e2e; production was unaffected but the code was fragile — cost if wrong: none.
- Task 23: Ruling: SW registers in production, or in dev only when NEXT_PUBLIC_ENABLE_SW=1 (set by the Playwright web server) — the SW checks must run against the e2e dev server; the flag is not a secret — cost if wrong: none in production.
- Task 23: Ruling: icons script is scripts/icons.tsx (renders the Mascot component) and the generated PNGs are committed — no build-time image step on Vercel — cost if wrong: re-run npm run icons after a mascot change.
- Task 23: Ruling: the outbox module and Player offline path pre-existed from Tasks 19–20, so outbox unit tests are characterization tests (mutation-checked by reasoning: removing the network-error break fails "stops at the first network error") — cost if wrong: none.
- Task 24: Ruling: CSP keeps script-src 'unsafe-inline' (no nonces) and adds 'unsafe-eval' + ws: only in dev — nonces force every page dynamic and complicate the SW; no third-party origins allowed — cost if wrong: weaker XSS mitigation than a nonce CSP.
- Task 24: Ruling: logger redacts by key name (answer/input/password/token/cookie/email/text/note…) and by token patterns; driver error messages only logged outside production because pg quotes row values — cost if wrong: less detail in production logs.
- Final: Ruling: abandoned sprint sets a personal best (reviewer: Minor) re-graded Important — AC-08 says no record by abandonment and docs/acceptance.md claimed Pass — fixed in this pass.
- Final: Ruling: reviewer's "second tab gets a dead Check" — depends on timing: a second key either returns the stored result with Next (already worked) or already_answered (was a dead end) — the already_answered path now moves to nextItem; test accepts both — cost if wrong: none.
- Final: Ruling: e2e login helper resets the rate limiter through a new E2E-only hook (/api/test/reset-limits, same gating as the other hooks) — the suite now exceeds 10 logins per 15 min for one seeded user — cost if wrong: none in production (hooks 404).
- Final: Ruling: declined-to-judge items (diagnostic shows right/wrong, CSP unsafe-inline, XP for unlimited short missions, assignments never auto-complete, audit/notes not purged by retention, exam drafts last-writer-wins across tabs) — all stand as product choices consistent with the spec; ranking XP cap bounds the competitive effect — cost if wrong: small, each a Phase 2 polish.
- Task 25: Ruling: project name chosen by the owner; Neon Free connected to Production only, so previews never touch production data; migrations ran over DATABASE_URL_UNPOOLED (advisory lock needs a session) — cost if wrong: previews have no DB until a Neon preview branch is added.
- Task 25: Ruling: framework pinned to nextjs in vercel.json after the first deploy served public/ as a static site (CLI-created project defaulted to "Other") — cost if wrong: none.

## Guardian tests (branch guardian-tests)

- Ruling: the guardian's practice profile hangs off a new users.sandbox_profile_id (ON DELETE SET NULL), not users.profile_id — the existing CHECK ties profile_id to the student role, and its ON DELETE CASCADE would let a profile delete remove the guardian account — cost if wrong: one more column to read in getActor.
- Ruling: own-question choices live inside answer_json (no separate choices_json column) — one validated document per question, frozen into the exercise at exam start — cost if wrong: none.
- Ruling: custom papers ignore the student's enabled units; built-in papers still honour them — the guardian picked the content explicitly — cost if wrong: a paper can include a unit the student has switched off.
- Ruling: an exam paper's name is snapshotted on the session and on the result (rubric_json.paperName) — results stay readable after a paper is renamed or removed — cost if wrong: an old result shows the old name.
- Ruling: an open exam of a different paper now blocks a new one (409 exam_open) instead of silently reopening — closes the deferred minor — cost if wrong: the student must finish or wait out the open exam first.
- Ruling: an assignment is completed only by an exam started after it was set and timed when it asks for a timer — found by an automated security review: an untimed exam opened earlier could complete a timed assignment — cost if wrong: none.
- Ruling: the guardian's sandbox tests reuse the student shell with a banner rather than a separate UI — same pages, same grading, no second code path — cost if wrong: the guardian sees student-style gamification.
- Ruling: engine unit tests for custom.ts/papers.ts were written before the code but first run after it (RED step not observed for those 7); the integration and security tests were observed failing first — cost if wrong: small, the unit tests assert on concrete values.
- Final (guardian tests): fixed "a 409 on another open exam could strand the student" (Important): Today now shows an "Exam in progress" card with Resume — e2e "an open exam stays reachable from Today" RED→GREEN.
- Final (guardian tests): fixed "fixed questions readable before the assigned attempt" (Important): an assigned custom paper is hidden from Challenges while the assignment is open — e2e assertion RED→GREEN. Ruling: a paper practised before it was assigned cannot be undone; the guardian should assign a fresh paper — cost if wrong: one guessable test.
- Final (guardian tests): fixed "case-variant custom:<UUID> is a second paper id" (Minor, cheap) — paper ids normalised to the stored id — integration "case-variant paper id" RED→GREEN.
- Final (guardian tests): minor (deferred): archiving a question used by a paper is not blocked; the paper then refuses to start (409 paper_outdated) and the preview shows a banner.

## Deferred (minor, from the final review)

- time-zone change applies immediately instead of from the next local day; can break a streak once.
- streak shields can accumulate over long streaks (min(1, earned − used) over 400 days).
- student can create an untimed exam via API for papers that are not assigned (assigned papers are now binding).
- unparseable exam inputs are scored zero without a "can't read this" hint during the exam.
- signing out deletes unsynced outbox answers without warning.
- per-email login limit lets someone who knows the guardian email lock them out for 15 min.
- ids matching [0-9a-f-]{36} but not valid UUIDs give 500 instead of 404.
- client-reported activeMs (≤ 1 h per attempt) can inflate guardian "active time" and speed figures.

## Spanish (2026-12-21, branch espanol)

- Ruling: Spanish only, no i18n layer — strings replaced in place — cost if wrong: a second language later means extracting strings.
- Ruling: only visible text is Spanish; code, comments, logs, CLI output, API error codes and JSON export keys stay English — cost if wrong: none for the learner.
- Ruling: CSV export headers are Spanish (the guardian opens them in a spreadsheet) — cost if wrong: scripts reading the old headers break.
- Ruling: "student" is rendered as "alumna", "paper" as "examen" in the guardian console and "simulacro" for the student, "check-up" as "Diagnóstico", "misconception" as "error de concepto" — see docs/glosario.md.
- Ruling: CATALOG_VERSION bumped to 2 — stored exercises record the content change.
- Ruling: production history untouched — read-only count found 0 sessions and 0 assignments.
- Existing sandbox profiles keep the old alias "Guardian practice" until recreated.

## School style, refuerzo and cálculo rápido (2026-12-21, branch estilo-colegio)

Source: the pupil's corrected exams, the MYP2 term rubric and the school's solution keys (kept in git-ignored `resources/`, never committed).
- Ruling: notation "·" and ":" everywhere a learner reads; parsers still accept ×, x, ÷ — cost if wrong: none.
- Ruling: simulacros show levels 0–8 per criterion (points out of 80, tens digit, 77–80 → 8); grade10 stays in stored data and API for compatibility but is not shown; old results derive levels from stored points — cost if wrong: a guardian who wanted the mark out of 10 loses it on screen.
- Ruling: refuerzo list in the database (profile_focus), never in code, because it is personal data about a minor. Focus skills are eligible regardless of prerequisites, get +0.25 priority and ≥ 30 % of main mission blocks, and stop being boosted once mastered ("superada") instead of after "2 weeks mastered" — simpler and no extra state — cost if wrong: focus ends a bit early.
- Ruling: the diagnostic is not altered by the refuerzo list (plan said it would) — the diagnostic measures a broad baseline; the list already drives practice — cost if wrong: the first check-up covers focus skills less.
- Ruling: §8.1 D part split 0,2/0,4/0,4/0,5/0,5 replaced by the school's D problem (APP.tripfull: unnecessary datum, per person, total, fraction of the total, does it make sense); §8.1 criterion weights and 40/45/15 difficulty kept — cost if wrong: D parts weigh differently than the original spec.
- Ruling: 007 adds ARI to every explicit enabled_units list (new units on by default) — cost if wrong: a guardian who restricted units sees one more island.
- Ruling: "tables" sprint v2 (adds division); v1 bests are kept in the DB but no longer listed — cost if wrong: an old record disappears from Progress.
- Final review (fresh agent): no security findings; fixed "duplicate tables record after the v2 bump" — integration "only the current version of a challenge is listed" RED→GREEN.
- minor (deferred): in exams a right value written as 2·2·3 scores zero (no feedback in exams); the prompt asks for powers.
- minor (deferred): POW part labels still show "3^?" for the missing exponent.

## Pistas graduadas (2026-12-22, branch pistas)

Spec: `docs/superpowers/specs/2026-12-22-pistas-design.md`.
- Ruling: hint ladder = authored hints, then worked-solution lines with the result masked as "?" (RHS of the last =/≈ when it is the result or a piece of it, and always on the last line; Resultado/Comprobación dropped) — no per-family authoring — cost if wrong: some step rungs reveal intermediate values a strong student would rather work out; a property test checks no rung ends in the result.
- Ruling: first rung free; −3 XP per further rung (floor 2); mastery credit kept while 2·paid ≤ paid rungs available; recovery bonus only with no paid rungs — cost if wrong: mastery is a little more generous than before (one hint used to remove it).
- Ruling: hintCount is recomputed from the ladder when an item is served, so exercises stored earlier get the full ladder — cost if wrong: none.
- Ruling (after final review): step rungs only where masking can hide the answer — numeric answers, single or all-numeric multi-part, every graded value masked; choice/order/true-false/remainder/factorization/expression answers and guardian-written questions get authored hints only — 102 of 165 variants keep the steps — cost if wrong: the other 63 variants help less until they get hand-written ladders.
- Ruling: the item view reports hintsOpened; the player replays opened rungs after a reload (free, idempotent) and ignores double clicks — cost if wrong: one extra request per opened rung on reload.
- Deferred: hand-written ladders (approach B) for the 63 variants without steps, starting with those with the most errors.
- minor (deferred): the review view still serves the stored hintCount (harmless once closed); the mask needs spaces around = (generated text always has them); the forced mask on the last line sometimes hides a value already in the prompt.

## Exam review, safe hand-in, assignments (2026-12-23, branch fix-exam-review-assignments)

Evidence (read-only production queries): the reported exam had every answer the client sent stored on time; the last question received no request (time ran out). The review page showed every single-answer exam question as "—" and "Todavía no" (it read exam answers one level too deep and took correctness from practice attempts, which exams do not have).
- Ruling: exam review shows the on-time answer per part as typed, the graded state per question, its points and the paper's total; unanswered questions are listed as "Sin responder". Late answers are not shown (they were not graded) — cost if wrong: a student does not see what she typed after time ran out.
- Ruling: hand-in waits for saves in flight and resends pending ones; with time left it refuses to hand in over unsaved answers and says so; at the deadline it hands in anyway — cost if wrong: a permanently failing save blocks an early hand-in until the deadline.
- Ruling: a guardian assignment is practised as assigned, ignoring the student's unit settings; the session carries the assignment id and finishing it with at least one answer marks it done — cost if wrong: an assignment can bring in a unit the guardian disabled elsewhere.
- Ruling: unit papers ("Control de …") are never cut down by unit settings; only the term exam is — cost if wrong: none.
- Ruling: migration 009 enables all units for every profile (owner's request) and titles the post-exam practice in Spanish; ticking every unit is stored as "all" and the settings form shows "all" as all ticked — cost if wrong: a guardian's earlier unit restriction is lost and must be set again.

## Groups, tutors and toque races (2027-01-01, branch grupos-carreras)

Spec: `docs/superpowers/specs/2027-01-01-grupos-carreras-design.md`.
- Ruling: a group is the existing family row plus a name; tutors are guardians of that row, so every guardian query keeps its isolation unchanged; one group per student (owner's choice) — cost if wrong: a student in two classes needs two accounts.
- Ruling: super admin = users.is_admin, set only by `npm run make-admin`; /admin lists all groups, creates a group with its first tutor, adds tutors, renames, issues tutor links, moves students; creating tutors, links and moves need a password from the last 10 minutes — cost if wrong: renaming does not ask for the password.
- Ruling: moving a student keeps the history (the new tutor sees it) and cancels open assignments and open races; custom papers of the old group already taken stay in the history — cost if wrong: an old review might reference a paper the new tutor cannot edit.
- Ruling: races score ranking XP (daily cap 300) earned in [accepted, accepted + 24 h), race bonuses excluded; win +10 XP, draw +5 each (0 if nobody practised); badges Rayo (first win) and Piloto (5 finished) — cost if wrong: a student capped for the day cannot catch up until the next day.
- Ruling: 3 toques per rolling 24 h, 3 open races per student, one open race per pair (unique index); both students must share scores and the group ranking must be on; the tutor's practice profile never races; no free text — cost if wrong: a very active class hits the limits.
- Ruling: races settle lazily (group page, Today, any race action) in the same transaction, idempotent through the xp_events unique key — cost if wrong: a finished race shows as finished only when someone of the group opens the app.
- Ruling: neutral language ("estudiante"), ranks Timonel/Comandante, badge "Rapidez con seguridad" — cost if wrong: none.
- Final review (fresh agent): no critical findings. Fixed:
  - race history crossed groups after a move ("moves a student…" now also checks that recent is empty), RED→GREEN;
  - open races survived opt-out or the ranking being switched off; settleRaces now cancels them ("stopping sharing… cancels open races"), RED→GREEN;
  - a 0–0 draw promised +5 XP (unit "promises only the bonus that is actually paid"), RED→GREEN;
  - an admin could issue a reset link for another admin ("adds a second tutor…" refuses admin accounts), RED→GREEN;
  - an open exam from the old group survived a move ("moving a student abandons an exam left open"), RED→GREEN;
  - bonus dated on the settle day instead of the end day ("the race bonus is dated on the day the race ended"), RED→GREEN.
- Ruling (after review): giveToque locks both profiles in id order before settling, serialising the opponent's cap and a concurrent move; the same lock order (profiles, then races) is used by moveStudent — cost if wrong: none.
- minor (deferred): timeLeft is computed during server render of the group page (can drift by a few seconds on hydration).

## Full keyboard for answers (2027-01-01, branch teclado-generico)

- Ruling: every answer box (practice, exams, guardian question value) uses inputmode="text". Numeric pads have no "/", "-" and, in some locales, no decimal comma, so fractions, negatives and Spanish decimals could not be typed on phones; exams have no on-screen keypad to fall back on. The practice keypad (with / , − ^) stays on touch devices — cost if wrong: the phone shows letters too, one extra tap to reach digits.
