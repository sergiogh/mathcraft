# MathQuest Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Phase 1 of MathQuest: a persistent, installable, adaptive math-training PWA for one family, deployed on Vercel + Neon at zero cost.

**Architecture:** Pure TypeScript core (exact math, generators, grading, adaptivity, gamification rules) with no I/O, under `src/math` and `src/engine`, exhaustively unit/property tested. A thin server layer (`src/server`) owns auth, authorization, transactions and Postgres via `pg`. Next.js App Router pages render the UI; route handlers under `app/api/v1` are the only path to data. The server is the authority for correctness, time, XP and records.

**Tech Stack:** Next.js (App Router) · TypeScript strict · React · Tailwind CSS · `pg` · `zod` · Vitest · Playwright · Docker Postgres locally · Neon Postgres + Vercel in production.

**Spec:** `docs/superpowers/specs/2026-12-18-mathquest-design.md` (decisions) + `docs/reference/original-spec-es.md` (requirements, § numbers).

## Global Constraints

- All UI copy, content, docs and code in **English**; decimals **displayed with comma** (`2,35`), lists of decimals separated by `;`; input accepts `,` or `.`; thousands separators and mixed separators rejected (`0,84.0` → invalid).
- Terms: GCD, LCM, "irreducible fraction", "remainder". Error-tag codes and skill-ID roots exactly as spec §4.3 / §4.1.
- Never use floats to decide equality; `Rational` over BigInt.
- Question payloads (`ExercisePublic`) never contain answer, seed, solution, hints or error signatures.
- No LLM, no paid API, no external trackers, no email sending.
- Timestamps UTC; civil dates via `Intl` in profile/family timezone, default `Europe/Madrid`; week Monday–Sunday.
- Touch keys ≥ 44×44 px; no drag-only interaction; AA contrast; `prefers-reduced-motion` honoured; sound off by default.
- Correct/incorrect always icon + text + colour.
- Mastery smoothing `100×(2+correct)/(4+attempts)`; "calibrating" below 5 attempts.
- Level-up: ≥10 recent evidences at current level, ≥9 of last 10 correct, on ≥2 distinct local days, ≥1 variant template. Downshift: ≤2 correct of last 5. Same `CON_*` tag twice in 5 → remediation.
- Spacing intervals `[1,3,7,14,30]` days; failed/assisted → back after 2–4 other questions and tomorrow; never advance twice the same local day.
- Selector mix 50% weak / 25% due review / 15% next curriculum / 10% strength; priority `0.45·gap + 0.30·overdue(days/7, cap 1) + 0.15·errorFreq(min(n,2)/2 in last 5) + 0.10·curriculumPriority`; ≤3 consecutive same family; assignment reserves ≥60%.
- XP: 10 (L1/L2), 15 (L3/L4) per independent correct; +5 recovery; 2 guided (once per instance); 20 mission; sprint `2×net` cap 50; exam 30 once per session; ranking-countable practice XP capped 300/day. Level `1 + floor(XP/250)`.
- Sprint score `max(0, correct − wrong)`; accuracy `correct/(correct+wrong)` or N/A; record valid only with ≥80% accuracy and ≥5 answered.
- Exam totals exactly 10.0; no feedback during exam.
- Secrets never in repo or `NEXT_PUBLIC_*`.

## Review Focus

1. **Double submit / reload mid-answer** (tap "Check" twice, flaky network): exactly one attempt, one XP event, same response returned → tests in Task 15 (`attempt is idempotent per key`, `second key on answered item returns existing result`).
2. **Unusual numeric input** (`" −3 "`, `.84`, `3/4 ` with spaces, `1.000`, empty, 200-char string, `3//4`, `0/0`): accepted equivalents graded right, garbage rejected with a format message — never "wrong answer" → tests in Task 2 (`parseNumberInput` table).
3. **Midnight / DST / timezone change** around the streak: 23:59 vs 00:01 local, last Sunday of March/October in Europe/Madrid → tests in Task 11 (`localDate`, `streak`).
4. **Two tabs/devices on the same session** (iPad and phone both open): first valid attempt wins, the other receives current state; no two competitive sprints at once → tests in Task 15/16 (`concurrent item submit`, `second sprint rejected 409`).
5. **Student guessing URLs** (guardian pages, other profile IDs, `/review` before finishing): 403/404, never data → tests in Task 21 (cross-family + role matrix).

---

## File Structure

```
app/
  layout.tsx, globals.css, manifest.ts, page.tsx (redirect)
  (public)/login/page.tsx, setup/[token]/page.tsx, install/page.tsx
  (student)/layout.tsx (header + bottom nav), today/, train/, train/[unit]/, challenges/,
            progress/, session/[id]/ (player), exams/[id]/ (exam player), review/[id]/, profile/
  (guardian)/guardian/ page.tsx, profiles/[id]/, assignments/, settings/
  api/v1/... route handlers (see Task 15–20)
  api/cron/retention/route.ts
src/
  math/ rational.ts parse.ts format.ts numtheory.ts expr.ts
  ui/math/ ast.ts MathView.tsx (MathML) speak.ts
  curriculum/ skills.ts units.ts
  engine/ prng.ts types.ts registry.ts distractors.ts grading.ts diagnose.ts
  engine/families/ nat.ts int.ts ord.ts div.ts pow.ts fra.ts dec.ts pat.ts app.ts com.ts
  engine/lessons.ts explanations (per tag)
  engine/ adaptive.ts scheduler.ts selector.ts mission.ts diagnostic.ts speed.ts
  engine/ xp.ts streak.ts badges.ts leaderboard.ts exams.ts blueprints.ts time.ts
  server/ db.ts tx.ts auth.ts passwords.ts tokens.ts access.ts ratelimit.ts http.ts csrf.ts
  server/services/ sessions.ts attempts.ts gamification.ts exams.ts progress.ts guardian.ts export.ts
  client/ outbox.ts (IndexedDB) api.ts sw-register.ts
  ui/ inputs/Keypad.tsx NumberInput.tsx FractionInput.tsx OrderInput.tsx ChoiceInput.tsx
      StepsInput.tsx QRInput.tsx FactorInput.tsx ExprInput.tsx
      exercises/Player.tsx Feedback.tsx Lesson.tsx Scratchpad.tsx
      charts/ Spark.tsx Bars.tsx Calendar.tsx  brand/ Mascot.tsx Island.tsx Avatar.tsx
db/migrations/001_init.sql  scripts/ migrate.ts create-guardian.ts reset-guardian.ts seed-dev.ts
public/ sw.js offline.html icons/icon-192.png icon-512.png apple-touch-icon.png
tests/ unit/ property/ integration/ e2e/
docker-compose.yml .env.example README.md vercel.json
```

---

### Task 1: Scaffold and toolchain

**Files:** Create `package.json`, `tsconfig.json` (strict, `noUncheckedIndexedAccess`), `next.config.ts`, Tailwind config via `globals.css`, `vitest.config.ts` (projects: unit+property no DB; integration with `DATABASE_URL_TEST`), `playwright.config.ts` (chromium, webkit, `iPhone 13` 390 px, `iPad (gen 7)` both orientations, 375 px custom), `docker-compose.yml` (postgres:16 on 5433), `.env.example`, `.gitignore`, `eslint.config.mjs`.

- [ ] Step 1: `git init`; create Next app (TS, App Router, Tailwind, ESLint, `src` dir off — we keep `app/` at root and `src/` for libs, alias `@/*` → `src/*`).
- [ ] Step 2: Add deps `pg zod`, dev `vitest @types/pg playwright @playwright/test tsx`.
- [ ] Step 3: Scripts: `dev build start lint typecheck(tsc --noEmit) test(vitest run --project unit --project property) test:int test:e2e db:migrate db:seed:dev create-guardian reset-guardian`.
- [ ] Step 4: Smoke test `tests/unit/smoke.test.ts` → `expect(1+1).toBe(2)`; run `npm test`, `npm run typecheck`, `npm run build`: all pass.
- [ ] Step 5: Commit `chore: scaffold`.

### Task 2: Exact rational arithmetic, parsing, formatting

**Files:** `src/math/rational.ts`, `src/math/parse.ts`, `src/math/format.ts`, tests `tests/unit/rational.test.ts`, `tests/unit/parse.test.ts`.

**Produces:**
```ts
export class Q { readonly n: bigint; readonly d: bigint; // normalized: d>0, gcd(|n|,d)=1
  static of(n: bigint|number, d?: bigint|number): Q; static parseDecimal(s: string): Q;
  add(o:Q):Q; sub(o:Q):Q; mul(o:Q):Q; div(o:Q):Q /* throws on /0 */; neg():Q; pow(e:number):Q;
  cmp(o:Q): -1|0|1; eq(o:Q):boolean; isInteger():boolean; isFiniteDecimal():boolean;
  decimalScale(): number|null; toJSON(): {numerator:string;denominator:string}; static fromJSON(j): Q }
export type ParsedNumber =
  | { ok: true; value: Q; form: 'integer'|'decimal'|'fraction'; reduced: boolean; raw: string }
  | { ok: false; reason: 'empty'|'too_long'|'invalid'|'ambiguous_separator'|'zero_denominator' };
export function parseNumberInput(s: string): ParsedNumber; // max 32 chars; trims; unicode − and ASCII -; ',' or '.' decimal; 'a/b' with optional sign; rejects thousands separators
export function formatQ(q: Q, style: 'decimal'|'fraction'|'auto'): string; // decimal uses comma: 0,84; negative uses '−'
```

- [ ] Step 1: Tests: `Q.of(6,8)` → n=3,d=4; `Q.of(1,-2)` → n=-1,d=2; division by zero throws; `parseNumberInput` table: `"0,84"`,`".84"`,`"0.840"`,`" 0,84 "` → value 21/25, form decimal; `"0,84.0"` → `ambiguous_separator`; `"1.000,5"` → invalid; `"−3"` and `"-3"` → −3 integer; `"6/8"` → value 3/4, `reduced:false`; `"3/0"` → zero_denominator; `""` → empty; 33-char → too_long; `"3//4"` → invalid; `formatQ(Q.of(21,25),'decimal')` → `"0,84"`; `formatQ(Q.of(-3,2),'fraction')` → `"−3/2"`; `Q.parseDecimal("4.2").div(Q.parseDecimal("0.06"))` eq 70; `Q.parseDecimal("0.375")` eq 3/8.
- [ ] Step 2: Run, see fail. Step 3: implement. Step 4: pass. Step 5: commit `feat(math): exact rationals and input parsing`.

### Task 3: Number theory and bounded expression parser

**Files:** `src/math/numtheory.ts`, `src/math/expr.ts`, tests `tests/unit/numtheory.test.ts`, `tests/unit/expr.test.ts`.

**Produces:**
```ts
gcd(a: bigint, b: bigint): bigint; lcm(a,b): bigint; gcdN(xs: bigint[]); lcmN(xs: bigint[]);
factorize(n: bigint): {prime: bigint; exp: number}[]; // n ≤ 10^9
isPrime(n: bigint): boolean;
parseFactorization(s: string): {ok:true; factors:{prime:bigint;exp:number}[]} | {ok:false; reason:string}; // "2^3·3^2", "2³ × 3²", "2*2*2*3*3", any order
parsePolyN(s: string, maxDegree: 0|1|2): {ok:true; coeffs: Q[] /* [c0,c1,c2] */} | {ok:false; reason:'invalid'|'unknown_variable'|'degree'|'too_long'};
  // grammar: + − × * · / ^ ² parentheses, integers/decimals, variable n only, implicit multiplication "2n", "n(n+1)"; expands to polynomial; no eval
```

- [ ] Tests: `factorize(72n)` → `[{2,3},{3,2}]`; gcd/lcm(48,72)=24/144; lcmN(4,6,9)=36; `parseFactorization("3² × 2³")` equals factorize(72); `"2*2*2*3*3"` ok; `"2^3·4"` → invalid (4 not prime); `parsePolyN("n(n+1)",2)` → [0,1,1]; `"2n+2"` → [2,2]; `"1,50+0,75n"` → [3/2,3/4]; `"2m+1"` → unknown_variable; `"n^3"` with max 2 → degree.
- [ ] Implement (recursive-descent parser → polynomial arithmetic with `Q` coefficients). Pass. Commit `feat(math): number theory and polynomial parser`.

### Task 4: Math AST and accessible MathML renderer

**Files:** `src/ui/math/ast.ts`, `src/ui/math/MathView.tsx`, `src/ui/math/speak.ts`, test `tests/unit/mathml.test.tsx` (render to static markup).

**Produces:**
```ts
export type MathNode =
  | {t:'num'; v: string}            // already formatted text, e.g. "2,35", "−7"
  | {t:'var'; v: string} | {t:'op'; v: '+'|'−'|'×'|'÷'|'='|'<'|'>'|'≈'|'?'|';'|','}
  | {t:'frac'; n: MathNode; d: MathNode} | {t:'pow'; b: MathNode; e: MathNode}
  | {t:'sqrt'; x: MathNode} | {t:'paren'; x: MathNode} | {t:'row'; xs: MathNode[]} | {t:'blank'};
export const m: { num(q: Q|bigint|number|string): MathNode; frac(a,b): MathNode; pow(b,e): MathNode; row(...xs): MathNode; /* etc. */ };
export function toMathML(n: MathNode): string;  // <math display="block"> with <mfrac>, <msup>, <msqrt>, <mo>, <mn>
export function speak(n: MathNode): string;     // "3 over 4 plus 1 over 6", "minus 3, squared"
export function MathView(p: {node: MathNode; block?: boolean}): JSX.Element // renders MathML + aria-label=speak()
```
Exercises carry `math` as serialized `MathNode` JSON (ExercisePublic.math is the JSON string).

- [ ] Tests: `toMathML(m.frac(3,4))` contains `<mfrac><mn>3</mn><mn>4</mn></mfrac>`; `m.pow(m.paren(m.num(-3)),2)` speaks "open bracket minus 3 close bracket squared"; negative numbers render `−`. Implement, pass, commit `feat(ui): MathML renderer`.

### Task 5: Curriculum catalogue

**Files:** `src/curriculum/units.ts`, `src/curriculum/skills.ts`, test `tests/unit/skills.test.ts`.

**Produces:**
```ts
export type UnitId = 'NAT'|'INT'|'ORD'|'DIV'|'POW'|'FRA'|'DEC'|'PAT'|'APP'|'COM';
export type Skill = { id: string; unit: UnitId; name: string; prerequisites: string[]; priority: number /*0..1*/;
  enabledDefault: boolean; timed: boolean /* false for word problems, explanations, long division */;
  contentVersion: number; order: number };
export const UNITS: {id: UnitId; name: string; island: string; initial: 'high'|'critical'|'new'|'strength'}[];
export const SKILLS: Skill[]; export const SKILL_BY_ID: Map<string, Skill>;
export const CATALOG_VERSION = 1;
```
One skill per micro-skill in spec §4 table (e.g. `NAT.tables`, `NAT.mental`, `NAT.decompose`, `NAT.mul`, `NAT.divide`, `NAT.remainder`, `NAT.estimate`; `INT.order`, `INT.opposite`, `INT.add`, `INT.sub`, `INT.dblneg`, `INT.mul`, `INT.div`, `INT.mixed`; …; `DEC.place` … `DEC.money`; `COM.steps`, `COM.equality`, `COM.error`, `COM.rule`, `COM.validate`). Priority: critical 1.0, high 0.8, new 0.9 (DEC), strength 0.4.

- [ ] Tests: ids unique; every prerequisite exists; graph acyclic; every §4.1 family id prefix maps to an existing skill; every unit has ≥1 skill; DEC skills ≥ 14. Implement, pass, commit `feat(curriculum): skill graph`.

### Task 6: Engine core — PRNG, types, registry, grading

**Files:** `src/engine/prng.ts`, `src/engine/types.ts`, `src/engine/registry.ts`, `src/engine/distractors.ts`, `src/engine/grading.ts`, tests `tests/unit/grading.test.ts`, `tests/unit/prng.test.ts`.

**Produces:**
```ts
// prng.ts
export function rng(seed: string): Rng; // sfc32 seeded from SHA-256(seed); deterministic
export interface Rng { int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T; shuffle<T>(xs: T[]): T[]; chance(p: number): boolean }
// types.ts  (spec §5.1 contract, with AnswerSpec using Q-JSON)
export type Difficulty = 1|2|3|4;
export type Interaction = 'number'|'fraction'|'order'|'choice'|'multi'|'qr'|'factorization'|'expression'|'steps'|'truefalse';
export type AnswerSpec = /* exactly spec §5.1, value:{numerator,denominator}; plus require?: 'integer'|'decimal'|'reducedFraction'|'any' */;
export type StepPart = { id: string; label: string; interaction: Exclude<Interaction,'steps'>; spec: Exclude<AnswerSpec,{kind:'steps'}>; points: number; choices?: Choice[]; unit?: string; dependsOn?: string[] };
export type ExercisePublic = { instanceId; templateId; contentVersion; skillIds; difficulty; prompt; math?: string; choices?; parts?: Omit<StepPart,'spec'>[]; items?: {id:string; text:string; math?:string}[]; interaction: Interaction; unitOptions?: string[]; hintCount: number; estimatedSeconds: number; timed: boolean };
export type ExercisePrivate = ExercisePublic & { seed; params; answer: AnswerSpec; workedSolution: string[]; hints: string[]; errorSignatures: {tag: ErrorTag; candidate: unknown; partId?: string}[]; fingerprint: string };
export type ErrorTag = 'CON_FRAC_ADD_DEN'|'CON_FRAC_DIV_INVERSE'|'CON_POWER_MULT'|'CON_POWER_QUOTIENT'|'CON_POWER_NESTED'|'CON_SIGN'|'CON_PRECEDENCE'|'CON_DEC_ALIGN'|'CON_DEC_COMPARE'|'CON_DEC_SCALE'|'CON_DEC_ROUND'|'READ_WRONG_DATA'|'READ_WRONG_OPERATION'|'CAL_ARITHMETIC'|'COM_MISSING_STEP'|'COM_UNIT'|'UNKNOWN'
  | 'CON_FRAC_NOT_REDUCED'|'CON_GCD_LCM_SWAP'|'CON_REMAINDER';  // additional tags, documented in lessons.ts
// registry.ts
export interface Family { id: string; skillIds: string[]; levels: Difficulty[]; variants: string[] /* template variant ids */;
  generate(r: Rng, level: Difficulty, variant: string): Omit<ExercisePrivate,'instanceId'|'seed'|'fingerprint'|'contentVersion'|'templateId'> & {params: Record<string,unknown>} }
export function register(f: Family): void; export function families(): Family[]; export function familiesForSkill(skillId: string): Family[];
export function instantiate(familyId: string, level: Difficulty, seed: string, variant?: string): ExercisePrivate; // retries ≤20 on internal rejection, then throws GenerationError
export function toPublic(e: ExercisePrivate): ExercisePublic;  // strips private fields
export function fingerprint(templateId: string, params: Record<string,unknown>): string; // sha256 of canonical JSON
// grading.ts
export type GradeResult = { correct: boolean; formOk: boolean; message?: 'reduce'|'format_decimal'|'format_integer'|'unit'|'invalid_input'; partial: number /* points 0..max */; parts?: Record<string,{correct:boolean; formOk:boolean; consistent?: boolean; points:number}>; matchedTags: ErrorTag[] };
export function grade(spec: AnswerSpec, input: unknown, sigs: ExercisePrivate['errorSignatures'], opts?: {guidedCarryForward?: boolean}): GradeResult;
```
Input shapes (client → server, validated by zod in Task 15): number/fraction `{text: string}`; order `{ids: string[]}`; choice `{ids: string[]}`; qr `{quotient: string; remainder: string}`; factorization `{text: string}`; expression `{text: string}`; steps `{parts: Record<string, input>}`.

- [ ] Tests: `require:'reducedFraction'` with `{text:"6/8"}` for 3/4 → `{correct:false, formOk:false, message:'reduce'}` and not tagged as wrong value; `{text:"0.840"}` against 21/25 decimal → correct; qr with remainder ≥ divisor → incorrect; order exact; multi-choice exact set; factorization any order; steps: parts graded separately, carry-forward: part 3 = part2Wrong+5 counts `consistent:true` when `guidedCarryForward`; `toPublic` output has no `answer|seed|hints|workedSolution|errorSignatures|params` keys (deep). `instantiate` same seed → identical output.
- [ ] Implement, pass, commit `feat(engine): core types, registry, grading`.

### Task 7: Generator families + property harness

**Files:** `src/engine/families/{nat,int,ord,div,pow,fra,dec,pat,app,com}.ts`, `src/engine/families/index.ts` (registers all), `tests/property/families.test.ts`, `tests/unit/fixtures.test.ts`, `src/curriculum/fixtures.ts`.

**Consumes:** Tasks 2–6. **Produces:** registered families with ids `<SKILL_ID>` or `<SKILL_ID>.<variant>`; `FIXTURES: {familyId; params; expected: AnswerSpec}[]` from spec §4.1 (every row) and §4.2 problems.

Each family implements spec §5.3 sampling constraints per level, generates **backwards** where needed (divisions, decimal quotients: pick divisor and quotient, compute dividend), produces `workedSolution` (English, comma decimals), ≥1 hint, `errorSignatures` computed from the misconception (e.g. FRA.add: `(a+c)/(b+d)` → `CON_FRAC_ADD_DEN`; FRA.div: `a·c/(b·d)` and inverting first → `CON_FRAC_DIV_INVERSE`; DEC.add right-aligned → `CON_DEC_ALIGN`; INT sign drop → `CON_SIGN`; ORD left-to-right ignoring precedence → `CON_PRECEDENCE`; POW multiply exponents in product → `CON_POWER_MULT`, base×exponent → `CON_POWER_MULT`, add when dividing → `CON_POWER_QUOTIENT`, add in nested → `CON_POWER_NESTED`; DEC.scale wrong direction → `CON_DEC_SCALE`; DEC.round wrong digit → `CON_DEC_ROUND`; DEC.order more-digits-bigger → `CON_DEC_COMPARE`; DIV GCD↔LCM → `CON_GCD_LCM_SWAP`). Choice distractors come from signatures, deduplicated and never equal to the answer; if <3 plausible distractors, interaction is free entry.

APP families: museum/trip (§4.2), shopping (§4.2), rope cutting, bottle fraction, lights LCM + lots GCD (with "which strategy?" choice part), platform pattern, + unit conversion, fair sharing with remainder interpretation, price comparison per unit, change from payment. Steps follow the universal system (what I look for → data → operation & why → calculation → unit → check); L1 all steps with hints, L2 fewer hints, L3 student orders procedure steps (OrderInput) and fills results. "Select relevant data" parts are `choice` with `exactSet:true`. Templates handle singular/plural.

COM families: `COM.error` builds a correct step chain from a generator (POW/FRA/INT/DEC/ORD), injects one misconception at step k, parts = pick wrong line (choice), correct value (number), reason (choice from reason catalogue in `lessons.ts`). `COM.validate`: check a result by inverse operation (choice + number). `COM.equality`: is this chain of equalities valid (truefalse + reason). `COM.rule`: pick the rule that justifies a step.

PAT families: table fill (steps), rule (expression linearN/quadraticN/monomial), predict term, inverse (which n gives value), possible/impossible with justification (truefalse + reason choice + bracketing numbers as number parts, e.g. 42<50<56).

- [ ] Step 1: Write `tests/property/families.test.ts`: for every family × level × variant, seeds `s0..s999`: generation succeeds; `grade(answer, canonicalInputFor(answer))` correct (independent solve: test-side `solve()` per family recomputes from `params` using Q arithmetic, not generator code); no divide-by-zero; distractors ≠ answer and pairwise distinct; `toPublic` leaks nothing; prompt non-empty and ≤ 400 chars; numbers within §5.3 bounds per level (each family exports `bounds(level)` checked against params); distinct fingerprints ≥ 50% of 1000 for levels with large spaces (≥20% for tables L1); same seed reproducible. Write `tests/unit/fixtures.test.ts`: every §4.1 row (e.g. `735÷15=49`, `437÷12 = 36 r 5`, `2⁵×2³÷2⁶=4`, `(5²)³÷5⁵=5`, `(−3)²=9; −3²=−9; (−3)³=−27`, `√144−3²=3`, `5/8,3/4,7/12` order, `1/2+3/4×2/3−(1/2)²=3/4`, `0,375→3/8`, `7/20→0,35`, `3,5−(1,2+0,3)×0,8=2,3`, `2n+2=40 → 19`, `n(n+1)=72 → 8`, `2⁶÷2²=2⁸` first error) graded correct via `familyFromParams(params)`, and the §4.3 misconception input is tagged (`3/4+1/6` input `4/10` → `CON_FRAC_ADD_DEN`; `4/5÷2/15` input `8/75` → `CON_FRAC_DIV_INVERSE`; `7,08+2,7` input `7,35` → `CON_DEC_ALIGN`; `−9+4` input `5` → `CON_SIGN`; museum step 2 input `96÷5=19,2` → `READ_WRONG_DATA`).
- [ ] Step 2: Implement families unit by unit (NAT, INT, ORD, DIV, POW, FRA, DEC, PAT, APP, COM), running the harness after each; commit per unit `feat(engine): <UNIT> families`.

### Task 8: Diagnosis and explanations

**Files:** `src/engine/diagnose.ts`, `src/engine/lessons.ts`, test `tests/unit/diagnose.test.ts`.

**Produces:**
```ts
export function diagnose(grade: GradeResult): { tags: ErrorTag[]; confident: boolean }; // >1 tag matched → confident:false, tags = candidates; none → ['UNKNOWN'] or ['CAL_ARITHMETIC'] if numeric and within ±10% / one-digit slip
export type Lesson = { tag: ErrorTag; title: string; rule: string; visual: 'fractionBars'|'numberLine'|'placeValue'|'decimalAlign'|'powerExpand'|'precedenceTree'|'factorTree'|'problemSystem'|'inverseCheck'; steps: string[]; reasons: {id:string; text:string}[] };
export const LESSONS: Record<ErrorTag, Lesson>;
export function feedbackFor(e: ExercisePrivate, g: GradeResult, d: ReturnType<typeof diagnose>): { praise?: string; issue?: string; rule?: string; steps: string[] }; // acknowledge what's right first; one concrete error; never claims a tag when !confident
```
- [ ] Tests: two matching hypotheses → `confident:false`, issue text does not name a specific misconception; every `ErrorTag` has a lesson; feedback never contains "wrong!"/"bad" (string check against a banned list). Implement, pass, commit.

### Task 9: Adaptivity — evidence, mastery, levels, spacing

**Files:** `src/engine/adaptive.ts`, `src/engine/scheduler.ts`, tests `tests/unit/adaptive.test.ts`, `tests/unit/scheduler.test.ts`.

**Produces:**
```ts
export type Evidence = { skillId: string; level: Difficulty; correct: boolean; independent: boolean; localDate: string; templateId: string; variant: string; tags: ErrorTag[]; activeMs: number; at: string /*ISO*/ };
export type SkillState = { skillId; activeLevel: Difficulty; status: 'new'|'calibrating'|'learning'|'mastered'|'review_due'|'remediation'; intervalStage: number /*0..5*/; dueAt: string|null; lastAdvanceDate: string|null; downshiftedFrom?: Difficulty; recoverCount: number };
export function recentIndependent(ev: Evidence[], skillId: string, level: Difficulty, nowISO: string): Evidence[]; // last 12 independent in last 60 days
export function masteryScore(ev: Evidence[]): { score: number; calibrating: boolean }; // 100*(2+c)/(4+n); calibrating n<5
export function updateSkillState(s: SkillState, ev: Evidence[] /* all for skill */, latest: Evidence, now: {iso: string; localDate: string}): SkillState; // level-up/downshift/remediation per Global Constraints
export function nextReview(s: SkillState, latest: Evidence, now: {iso: string; localDate: string; tz: string}): { intervalStage: number; dueAt: string; sameSessionRetryAfter?: number /*2..4*/ };
export function globalMastery(states: SkillState[], ev: Evidence[], enabledSkillIds: string[]): { index: number|null; coverage: number /*0..1 calibrated share*/ };
```
- [ ] Tests (AC-07): 10 independent at L1, 9 correct, across 2 local days, 2 variants → level 2; same but 1 day → stays L1; same but 1 variant → stays L1; last 5 with 2 correct → downshift + status remediation; recovered to 4/5 → back up; two `CON_FRAC_ADD_DEN` in last 5 with score 90 → remediation; intervals 1→3→7→14→30, capped 30; second correct same local day → no advance; incorrect → stage 0, retryAfter in 2..4, dueAt = tomorrow local start; assisted attempts never count; no recent evidence 60d → `review_due` not reset; coverage reflects only calibrated skills. Implement, pass, commit.

### Task 10: Session composition — selector, mission, diagnostic, speed

**Files:** `src/engine/selector.ts`, `src/engine/mission.ts`, `src/engine/diagnostic.ts`, `src/engine/speed.ts`, tests matching.

**Produces:**
```ts
export type Candidate = { skillId: string; category: 'weak'|'due'|'next'|'strength'; gap: number; overdueDays: number; errorFreq: number; curriculumPriority: number; familyId: string; level: Difficulty };
export function priority(c: Candidate): number;
export function selectBlock(cands: Candidate[], n: number, opts: { seed: string; assignmentSkills?: string[]; recentFamilies: string[]; usedFingerprints: Set<string> }): Candidate[]; // 50/25/15/10 with rounding, ≥1 due if any, fill from other categories when empty, ≤3 consecutive same family, assignment ≥60%
export function eligibleSkills(states: Map<string,SkillState>, enabled: Set<string>): string[]; // prerequisites as filter: a skill is eligible if all prereqs have any independent correct OR the student explicitly chose the topic
export type MissionMode = 'short'|'normal'|'intensive';
export type MissionSection = { kind: 'warmup'|'workshop'|'application'|'sprint'|'review'|'exam_part'; count: number; timed: boolean };
export function missionPlan(mode: MissionMode, minutes: number, sprintUnlocked: boolean): MissionSection[]; // normal: warmup 8–12 (scaled by minutes), workshop 5–8, application 1–2, sprint 1 (if unlocked; else omitted), review 2–4; short: 3/2/1; intensive: normal + application 2 more + exam_part 4
export const DIAGNOSTIC_BLUEPRINT: { skillId: string; level: Difficulty }[]; // 24 items: 3 NAT, 3 INT/ORD, 3 DIV, 4 FRA, 3 POW, 5 DEC, 2 APP, 1 PAT
export function medianSeconds(ev: Evidence[], familyId: string, level: Difficulty): number|null; // null if < 10 independent correct
export function sprintUnlocked(ev: Evidence[], skillScope: string[], sessionsAccuracy: {sessionId:string; acc:number; n:number}[]): boolean; // ≥90% in 2 sessions and ≥10 attempts
```
- [ ] Tests: block of 8 with all categories → 4/2/1/1; no due → redistributes, still 8; due exists with n=3 → ≥1 due; assignment → ≥60% from assigned skills; never 4 consecutive same family; deterministic for same seed; prereq filter; mission short = 6 gradable items; diagnostic blueprint = 24 with exact distribution; median null with 9 samples, wrong answers excluded. Implement, pass, commit.

### Task 11: Time, streak, XP, badges, leaderboard, sprint scoring

**Files:** `src/engine/time.ts`, `src/engine/streak.ts`, `src/engine/xp.ts`, `src/engine/badges.ts`, `src/engine/leaderboard.ts`, tests matching.

**Produces:**
```ts
export function localDate(iso: string, tz: string): string; // 'YYYY-MM-DD'
export function weekStart(localDate: string): string; // Monday
export function addDays(localDate: string, n: number): string;
export function startOfLocalDayUTC(localDate: string, tz: string): string;
export type Day = { localDate: string; completedMissions: number; freezeUsed: boolean };
export function computeStreak(days: Day[], today: string): { current: number; best: number; freezesAvailable: number; consistency30: number }; // freeze: earned per 4 study days in a Mon–Sun week, max 1 held, auto-applied to a single missing day
export function applyFreeze(days: Day[], today: string): { coverDate: string } | null;
export type XpEvent = { type: 'answer'|'recovery'|'guided'|'mission'|'sprint'|'exam'|'challenge'; sourceId: string; points: number };
export function xpForAttempt(a: { correct: boolean; independent: boolean; level: Difficulty; guided: boolean; recoveryOf?: string; instanceGuidedAwarded: boolean }): XpEvent[];
export function xpForSprint(net: number): number; // min(50, 2*net)
export function rankingXp(dayTotal: number, add: number): number; // cap 300/day for ranking
export function levelFromXp(xp: number): number; export const RANKS: {minLevel: number; name: string}[]; // levels 1,5,10,20,40, original names (e.g. Deckhand, Navigator, Cartographer, Captain, Admiral of Numbers)
export function sprintScore(c: number, w: number): { score: number; accuracy: number|null; validRecord: boolean };
export type BadgeCode = 'FRAC_10_2DAYS'|'CHECKED_5_PROBLEMS'|'RECOVERED_3'|'SPRINT_20_90'|'SPEEDUP_15';
export function evaluateBadges(input: BadgeInput): BadgeCode[]; // deterministic per spec §7
export function rankSprint(rows: {alias:string; correct:number; wrong:number; finishedAt:string}[]): ...; // ties: more correct, fewer wrong, earlier finish
export function rankXp(rows: {alias:string; xp:number}[]): {alias; xp; rank}[]; // equal xp equal rank, alias order
export const WEEKLY_CHALLENGES: {code:string; target:number; label:string}[]; // 4 missions, 10 decimals independent, 2 full problems, 1 valid sprint
```
- [ ] Tests (AC-09, AC-10): sprintScore(18,2) → 16, 0.9, valid; (4,0) → invalid (<5); (8,3) → invalid (<80%); localDate `2026-03-29T00:59:00Z` Madrid = 03-29 (CET→CEST switch), `2026-10-24T22:30:00Z` Madrid = 10-25; 23:59 vs 00:01 local days differ; streak across DST unaffected; freeze covers single gap after 4 study days; week Monday start; tz change takes effect next day (function receives tz per day from history); xp table values; rankXp ties. Implement, pass, commit.

### Task 12: Exam blueprints and scoring

**Files:** `src/engine/blueprints.ts`, `src/engine/exams.ts`, tests `tests/unit/exams.test.ts`.

**Produces:**
```ts
export type Criterion = 'A'|'B'|'C'|'D';
export type Slot = { id: string; criterion: Criterion; familyId: string; level: Difficulty; points: number; partPoints?: Record<string, number> };
export type Blueprint = { id: 'diagnostic15'|'unit_DEC'|'unit_FRA'|'unit_NAT'|'unit_INT'|'unit_DIV'|'unit_POW'|'term45'|'intensive45'; minutes: number; slots: Slot[]; units: UnitId[] };
export const BLUEPRINTS: Blueprint[]; // §8.1 term45 exactly; unit_DEC per §8 (2/2/2/1/1/2); unit_FRA (2/2/2/2/2)
export function buildExam(bp: Blueprint, enabledUnits: UnitId[], seed: string): { slots: Slot[] }; // drops disabled-unit slots, rescales per criterion weights, sum === 10
export function scoreExam(slots: Slot[], grades: Record<string, GradeResult>): { raw: number; max: 10; byCriterion: Record<Criterion,{points:number; max:number; pct:number}>; grade10: number };
```
- [ ] Tests (AC-11): every blueprint sums to 10 (rational sum, not float); §8.1 term45 slot points match table (A1..A5 1,0; B 1,5; C 1,5; D 2,0) and D parts 0,2/0,4/0,4/0,5/0,5; term45 difficulty by points ≈ 40/45/15 (±5); buildExam with DEC disabled still sums 10; scoreExam partial points. Implement, pass, commit.

### Task 13: Database schema and migration runner

**Files:** `db/migrations/001_init.sql`, `scripts/migrate.ts`, `src/server/db.ts`, `src/server/tx.ts`, test `tests/integration/migrate.test.ts`.

Schema = spec §10.2 tables (UUID PKs via `gen_random_uuid()`), plus: `users(id, email citext unique, password_hash, role, family_id, profile_id null, created_at, disabled_at)`, `auth_sessions(id, user_id, token_hash unique, created_at, last_seen_at, expires_at, user_agent)`, `setup_tokens(id, user_id, token_hash unique, purpose 'setup'|'reset', expires_at, used_at)` (replaces `invites`; spec "invites" semantics kept), `rate_limits(key, window_start, count, PK(key, window_start))`, `exam_answers(session_item_id, part_id, revision, input_json, saved_at, late bool, PK(session_item_id, part_id))`, `guardian_notes(id, profile_id, guardian_id, text ≤2000, created_at)`, `diagnostic_baselines(id, profile_id, session_id, created_at)`. All profile-owned tables `ON DELETE CASCADE` from `profiles`; `profiles` cascade from `families`. Indexes per §10.2. `skills` table seeded from catalogue by migrate script (upsert by id + content_version). Constraints: `attempts unique(session_item_id, attempt_no)`, `unique(profile_id, idempotency_key)`; `xp_events unique(profile_id, event_type, source_id)`; `session_items unique(session_id, position)`; partial unique index `sessions(profile_id) where mode='sprint' and state in ('new','in_progress')` (no two competitive sprints).

**Produces:** `pool()`, `query<T>(sql, params)`, `withTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T>` (SERIALIZABLE retry ×3 on 40001).

- [ ] Test: migrate from empty DB twice (idempotent) → all tables exist; delete family cascades to every profile-owned table (count = 0 in each). Run `docker compose up -d db && npm run test:int`. Commit `feat(db): schema and migrations`.

### Task 14: Auth and access layer

**Files:** `src/server/passwords.ts`, `src/server/tokens.ts`, `src/server/auth.ts`, `src/server/access.ts`, `src/server/ratelimit.ts`, `src/server/csrf.ts`, `src/server/http.ts`, `scripts/create-guardian.ts`, `scripts/reset-guardian.ts`, routes `app/api/v1/auth/{login,logout,setup,me}/route.ts`, pages `app/(public)/login`, `app/(public)/setup/[token]`, tests `tests/integration/auth.test.ts`.

**Produces:**
```ts
hashPassword(p: string): Promise<string>; verifyPassword(p: string, h: string): Promise<boolean>; // scrypt N=2^15, r=8, p=1, 16B salt, timingSafeEqual
newToken(): { token: string; hash: string }; // 32B base64url, sha256 hex
createSetupToken(c, userId, purpose): Promise<string>; // 72 h, invalidates previous unused
consumeSetupToken(c, token, password): Promise<{userId}>; // single use; 410 on used/expired
login(email, password, ip): Promise<{cookie: string}>; logout(); 
type Actor = { userId: string; role: 'guardian'|'student'; familyId: string; profileId: string|null; tz: string; recentAuthAt: string };
getActor(req): Promise<Actor|null>;
requireStudent(req): Promise<Actor & {profileId: string}>;
requireGuardian(req): Promise<Actor>;
requireGuardianOf(req, profileId): Promise<Actor>; // 404 if profile not in family
requireRecentAuth(actor, minutes=10): void; // 401 'reauth_required'
api<T>(handler: (req, ctx) => Promise<T>): RouteHandler; // zod errors→400, AuthError→401/403, NotFound→404, Conflict→409, RateLimited→429; checks Origin on non-GET (csrf); JSON body ≤ 32 KB
rateLimit(key: string, limit: number, windowSec: number): Promise<void>; // login 10/15min per email and 30/15min per IP; attempts 120/min per profile
```
Cookie `mq_session`, `HttpOnly; Secure (prod); SameSite=Lax; Path=/; Max-Age=180d`; sliding refresh when `last_seen_at` > 1 day old. `create-guardian -- --email a@b [--tz Europe/Madrid]` creates family+guardian, prints `${APP_URL}/setup/<token>`.

- [ ] Tests: setup token single use and expiry (410); wrong password 401 with generic message; 11th login in window 429; cookie flags; mutation with foreign Origin → 403; student calling `requireGuardian` → 403; guardian of family A → profile of B → 404; reauth required after 10 min for destructive. Implement, pass, commit.

### Task 15: Sessions and attempts service + API

**Files:** `src/server/services/sessions.ts`, `src/server/services/attempts.ts`, routes `app/api/v1/sessions/route.ts`, `[id]/route.ts`, `[id]/attempts/route.ts`, `[id]/hint/route.ts`, `[id]/skip/route.ts`, `[id]/pause/route.ts`, `[id]/resume/route.ts`, `[id]/finish/route.ts`, `[id]/review/route.ts`, tests `tests/integration/sessions.test.ts`.

**Produces (HTTP, spec §10.3):**
- `POST /api/v1/sessions {mode:'mission'|'practice'|'diagnostic'|'sprint'|'exam'|'retry', missionMode?, minutes?, scope?: {skillIds?: string[]; unit?: UnitId; challengeId?: string; blueprintId?: string}, assignmentId?}` → `{sessionId, state, progress:{completed,target}, item: {itemId, position, section, exercise: ExercisePublic} | null, deadlineAt?}`. Resumes an existing in-progress session of the same mode/local date instead of creating a duplicate.
- `GET /api/v1/sessions/:id` → same shape (current item, never upcoming private data).
- `POST /:id/attempts {itemId, answer, idempotencyKey (uuid), activeMs (0..3_600_000)}` → practice: `{accepted, correct, formOk, message?, independent, earnedXp, feedback:{praise?,issue?,rule?}, solutionSteps, lesson?: Lesson, offerEasier?: boolean, retryAvailable: boolean, sessionProgress, nextItem}`; exam: `{accepted, saved:true, revision}`; after deadline: `{accepted:false, reason:'expired'}` (stored `late`).
- `POST /:id/hint {itemId, hintIndex}` → `{hint}`; marks item assisted (`hint_events`).
- `POST /:id/skip {itemId}` → `{nextItem}`; no XP; abandon counted.
- `POST /:id/pause` / `/resume` → state; 409 for sprint/exam.
- `POST /:id/finish` → idempotent summary `{accuracyIndependent, correctedConcepts: ErrorTag[], xp, record?, badges, nextGoal, streak}`.
- `GET /:id/review` → only when `completed|expired`: items with prompt, input, correct answer, worked solution, tags.

Attempt transaction (`withTx`): lock session item `FOR UPDATE`; if `idempotency_key` exists → return stored response (`attempts.response_json`); if item already has a first attempt → return current state (no new first attempt; a later attempt on the same item is `attempt_no+1`, never independent); load private exercise; `grade`; `diagnose`; compute `independent` (first attempt, no hint_events, not reveal, fingerprint not seen in 30 days); insert attempt; update `skill_state` via `updateSkillState` + `nextReview`; insert XP events (`ON CONFLICT DO NOTHING`); update `daily_activity`; plan next 2–3 items (frozen in `session_items` with state `planned`) using `selectBlock`; after 3 consecutive wrong set `offerEasier:true`; when wrong and conceptual tag, insert a remediation item (isomorphic family, new seed) as next. Mission counts toward streak when ≥6 gradable items answered and finished.

Exercise creation: `exercises` row with `public_json`, `private_json`, seed = `randomBytes(16)`; 30-day fingerprint check against `attempts` join, ≤20 retries.

- [ ] Tests: AC-02 (create, 5 attempts, new "device" cookie resumes same item/progress/XP); AC-03 (same key ×3 → 1 attempt, 1 xp_event, identical body; new key on answered item → no duplicate first attempt); AC-06 (`4/10` → tag `CON_FRAC_ADD_DEN`, lesson returned, next item differs in fingerprint and is FRA.add-isomorphic; guided correct → `independent:false`, no mastery credit); payload of GET never contains `"answer"`/`"workedSolution"`; review 403 before finish; concurrent submits from two connections on same item → one first attempt (Review Focus 4). Implement, pass, commit.

### Task 16: Sprints, challenges, records, leaderboard API

**Files:** `src/server/services/gamification.ts`, routes `app/api/v1/challenges/route.ts`, `app/api/v1/leaderboard/route.ts`, `db` seed of `challenge_definitions` (tables 2–12 L1, mental add, integers add/sub, fraction equivalence, decimal ×/÷10/100/1000, squares; each with 60/90/120 s), tests `tests/integration/gamification.test.ts`.

**Produces:** sprint session: server sets `started_at`, `deadline_at = started_at + duration`; items pre-generated in a fixed scope (not adaptive); attempts after `deadline_at + 2s grace` → `late`; finish computes `sprintScore`, upserts `personal_bests` only if valid and better (tie-break per spec), XP `xpForSprint` once (`source_id=session`). `GET /challenges` → definitions + eligibility (`sprintUnlocked`) + personal best + weekly challenge progress. `GET /leaderboard?scope=self|family&week=YYYY-MM-DD&challengeId=` → self: weekly/monthly/all-time bests; family: only if `families.ranking_enabled` and ≥2 opted-in students, filtered by challenge id+version+duration and week; never global. Profile `sharing_opt_in` toggle via `PATCH /api/v1/me/settings`.

- [ ] Tests: AC-09 (18 correct + 2 wrong in 60 s → score 16, 90%; answer at deadline+3s → late, not counted; finish ×2 → one XP event); second concurrent sprint → 409; AC-14 (hidden student excluded; different version/duration excluded; week boundary Monday in family tz; ties deterministic). Commit.

### Task 17: Exams service

**Files:** `src/server/services/exams.ts`, routes `app/api/v1/sessions/[id]/answers/route.ts` (`PUT {itemId, partId, input, revision}` → `{revision}`; 409 on stale revision), extend finish/review, tests `tests/integration/exams.test.ts`.

Exam session: `buildExam` → all items created and frozen before start; `deadline_at` from blueprint minutes or guardian config, or null (no clock); no feedback in any response; marking for review stored client+server (`session_items.flagged`); finish (voluntary or on first request after deadline, plus lazy expiry on GET) grades last saved answer per part, writes `exam_results` (rubric_json with per-criterion), XP 30 once, generates remediation assignments for weak skills (`assignments` with source `exam`); first result and retakes stored separately (`attempt_index`). Free-text justification stored `pending_review`. Questions near-identical to today's mission excluded (same family+level+params fingerprint).

- [ ] Tests: AC-11 (term45 max 10.0; GET during exam has no solutions/hints, hint endpoint 409; drafts saved with revision; stale revision 409; finish shows A/B/C/D breakdown; expiry with saved answers grades them; late PUT stored late). Commit.

### Task 18: Progress, history, guardian APIs, export, deletion, retention

**Files:** `src/server/services/progress.ts`, `src/server/services/guardian.ts`, `src/server/services/export.ts`, routes `app/api/v1/progress`, `app/api/v1/history`, `app/api/v1/me/settings`, `app/api/v1/guardian/{profiles,invites,assignments,notes}`, `app/api/v1/guardian/profiles/[id]/{report,settings,export,reset-diagnostic,signout}`, `DELETE app/api/v1/guardian/profiles/[id]`, `app/api/cron/retention/route.ts` (requires `Authorization: Bearer ${CRON_SECRET}`), `vercel.json` cron daily 03:17 UTC, tests `tests/integration/guardian.test.ts`.

**Produces:** progress = `{today:{accuracy,n}, d7, d30, fluency: per family/level {median, perMinute, trend|null}, mastery: per skill {level, score, calibrating, lastIndependentCorrect, dueAt, status}, transfer: {A,B,C,D: {points,max}}, globalIndex, coverage, streak, xp, level, rank, records, calendar: Day[], nextGoal, upcomingReviews}`. Guardian report adds: independent vs assisted counts, accuracy by criterion, families with conceptual errors, item detail (prompt, input, solution, first wrong step), speed evolution at equal difficulty, active time, recovered vs stalled concepts, diagnostic vs last 10 comparable items, alerts (≥2 same CON tag in 5; stall after 3 sessions; accuracy <70% over 10; review overdue >7 days). Guardian actions: create student (email+alias → setup link), regenerate link, sign out devices, settings (session minutes, short minutes, timer pref, enabled units, ranking toggle, timezone, retention months), assignments, notes, export (`?format=csv|json`, requires recent auth; CSV columns: submitted_at, local_date, skill_id, family, level, correct, independent, hints, error_tags, active_ms, prompt), delete profile (recent auth + typed alias confirmation; cascades; audit event without content), reset diagnostic. Every guardian action writes `audit_events`.

- [ ] Tests: AC-15 (export contains attempts; delete → profile/sessions/attempts/xp/bests rows 0; student login afterwards 401; leaderboard no longer lists alias); AC-08 (median null with <10; wrong fast answers don't improve median); retention cron deletes attempts older than N months, keeps daily_activity; cron without secret 401. Commit.

### Task 19: UI foundation — theme, shell, auth pages, onboarding

**Files:** `app/globals.css` (tokens: indigo `#3730a3`, turquoise `#0d9488`, cream `#fdf8ee`, coral `#e8634a`, ink `#1e1b3a`; dark not required for Phase 1 → builder call: support `prefers-color-scheme` with darkened tokens), `app/layout.tsx`, `app/(student)/layout.tsx` (header: avatar, XP level, streak flame-less "compass" icon, settings; bottom nav Today/Train/Challenges/Progress with `env(safe-area-inset-*)`), `src/ui/brand/{Mascot,Island,Avatar}.tsx` (original inline SVG: robot explorer "Bolt"; 8 original avatars), login, setup, profile page (avatar, text size S/M/L/XL, reduce motion, sound toggle, logout), `app/(public)/install/page.tsx` (iPad/iPhone Add to Home Screen steps), `src/client/api.ts` (fetch wrapper with JSON, error mapping, pending state).

- [ ] Playwright `tests/e2e/shell.spec.ts`: login → today visible; at 375 px no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`); tab through nav with keyboard; axe-free check via `@axe-core/playwright` on login, today (no serious violations). Commit.

### Task 20: Exercise player and inputs

**Files:** `src/ui/inputs/*`, `src/ui/exercises/{Player,Feedback,Lesson,Scratchpad}.tsx`, `app/(student)/session/[id]/page.tsx`, `src/ui/lessons/visuals.tsx` (SVG: fraction bars, number line, place-value table, decimal alignment, power expansion, precedence tree, factor tree, problem system).

Player: progress bar, section label, one main question per screen (steps/exam allowed multi-part), large MathView prompt, input per `interaction`, "Check" button, optional hint (shows count, warns it makes the answer practice-only), feedback region with `aria-live="polite"` reserved height (no layout shift), lesson panel, "Try a similar one", "Easier one?" after 3 wrong, pause, exit (no blocking). Keypad: digits, `,`, `.`, `−`, `/` (fraction), `⌫`, `✓`; toggles off when a physical keyboard is used; keys ≥ 44 px. OrderInput: up/down buttons per row. iPad landscape (`min-width: 1024px` and landscape): two columns (prompt+input | scratchpad textarea + worked steps). Active-time: `performance.now()` accumulating only while `document.visibilityState==='visible'` and not paused; sent as `activeMs`. Optional timer display (profile pref), never shown on first-explanation items. Summary screen (`finish` result) with "One more challenge" button.

- [ ] Playwright `tests/e2e/player.spec.ts`: practice FRA.add with keyboard only → answer `4/10` → feedback shows "Not quite" + icon + lesson with fraction bars; next item different; keypad works at 375 px; feedback doesn't move the input (bounding box y before/after equal). Commit.

### Task 21: Pages — Today, Train, Challenges, Progress, Exams; security matrix

**Files:** `app/(student)/today/page.tsx` (greeting, Start mission (mode chooser short/normal/intensive), resume, streak, daily goal, island skill map, personal best), `train/page.tsx` (island map of units → `train/[unit]` with skills, level, mastery, "Practice", "Mistakes lab" (retry recent errors), "Mental calc" free practice), `challenges/page.tsx` (sprints with eligibility and bests, weekly challenges, exams list, private leaderboard), `progress/page.tsx` (three indices with coverage, unit cards, calendar, evolution charts with text alternative, upcoming reviews, records), `exams/[id]/page.tsx` (section navigation, flag for review, scratchpad, draft autosave, confirm submit, timer if set), `review/[id]/page.tsx`, first-run: diagnostic invitation (can split into 2 blocks; skip allowed; optional confidence question at end), `tests/integration/security.test.ts`, `tests/e2e/flows.spec.ts`.

- [ ] Integration (AC-12, Review Focus 5): two families seeded; family B student/guardian requests to every A resource (sessions, review, progress via profile param ignored, guardian report, settings, export, delete, leaderboard) → 403/404 and no A data in body; student → `/api/v1/guardian/*` 403; student POST forged `earnedXp` / `profileId` fields ignored (zod strict → 400).
- [ ] E2E: diagnostic → mission → summary → progress shows calibrating states; sprint 60 s with fake clock (`page.clock`) → score shown; exam with drafts → reload → answers preserved → submit → A/B/C/D. Commit.

### Task 22: Guardian UI

**Files:** `app/(guardian)/guardian/page.tsx` (family overview, alerts, add student → shows setup link with copy button and expiry), `profiles/[id]/page.tsx` (report sections from Task 18, item drill-down, notes), `assignments/page.tsx`, `settings/page.tsx` (per-profile and family settings, ranking toggle, export, delete with typed alias + password re-auth, reset diagnostic, sign out devices). Guardian layout has no student nav; students redirected away.

- [ ] E2E `tests/e2e/guardian.spec.ts`: guardian creates student → link → student sets password in new context → guardian sees attempts after student answers; export CSV downloads; delete flow requires re-auth and alias; afterwards student context gets redirected to login. Commit.

### Task 23: PWA, offline outbox

**Files:** `app/manifest.ts` (name MathQuest, standalone, theme indigo, icons 192/512 maskable), `public/icons/*` (generated by `scripts/icons.ts` from Mascot SVG using `sharp` dev dep), `public/sw.js` (cache-first for `/_next/static/*`, icons, `offline.html`; network-only for `/api/*` and HTML documents with `offline.html` fallback on navigation failure), `src/client/sw-register.ts`, `src/client/outbox.ts`:

```ts
openOutbox(userId: string): Promise<Outbox>;
interface Outbox { put(op: {key: string; url: string; body: unknown; createdAt: number}): Promise<void>; pending(): Promise<Op[]>; remove(key: string): Promise<void>; saveDraft(itemId: string, value: unknown): Promise<void>; draft(itemId: string): Promise<unknown>; clear(): Promise<void> }
flush(outbox, fetcher): Promise<{sent: number; failed: number}>; // on 'online' event and on load; exponential backoff
```
Player writes the attempt to outbox before POST; shows "Pending sync" (no correctness, no XP) on network failure; removes on server response (any 2xx/4xx terminal). Logout clears outbox and drafts.

- [ ] Unit (fake-indexeddb): put/pending/remove; flush retries once per call. E2E AC-13: `context.setOffline(true)` → submit → "Pending sync" → offline false → exactly one attempt in DB (query via test helper endpoint enabled only when `E2E_TEST_HOOKS=1`, never in production). Manifest served with icons; SW not caching `/api/` (assert `caches` keys contain no `/api/`). Commit.

### Task 24: Hardening, docs, full verification

**Files:** `next.config.ts` headers (CSP `default-src 'self'; script-src 'self' 'unsafe-inline'` (Next requirement, builder call), `frame-ancestors 'none'`, `Referrer-Policy no-referrer`, `X-Content-Type-Options nosniff`, `Permissions-Policy camera=(), microphone=(), geolocation=()`), `robots.txt` disallow all + `noindex` meta, logs never include answers/tokens (logger helper `src/server/log.ts` with redaction), `README.md` (English: local setup, env, migrations, create guardian, add student, tests, build, Vercel + Neon deploy, limits), `.env.example` (`DATABASE_URL`, `DATABASE_URL_TEST`, `APP_URL`, `CRON_SECRET`, `E2E_TEST_HOOKS`), `scripts/seed-dev.ts` (two synthetic families; refuses on production host), `docs/decisions.md` (all builder calls), `tasks/todo.md` review section.

- [ ] Run: `npm run lint && npm run typecheck && npm test && npm run test:int && npm run build && npm run test:e2e`; all green. Fresh DB migrate from zero. Record AC table pass/fail in `docs/acceptance.md`. Commit.

### Task 25: Deploy (Vercel + Neon)

- [ ] Verify `vercel whoami`. If logged out: stop and ask owner. Else `vercel link --yes` (new project `mathquest`), `vercel integration add neon` (free plan; accept terms `--yes`), confirm `DATABASE_URL` in Production; create Neon branch for Preview if available, else document.
- [ ] Set `APP_URL`, `CRON_SECRET` (random) via `vercel env add`. Run `DATABASE_URL=<prod> npm run db:migrate`.
- [ ] `vercel deploy` (preview) → smoke (login page 200, `/api/v1/auth/me` 401, manifest 200, security headers present). `vercel deploy --prod` → same smoke.
- [ ] `npm run create-guardian -- --email <owner email from owner>` against prod — ask the owner for the email; print setup link to owner only.
- [ ] Report URL, AC status, limits (AC-16 manual pending).
