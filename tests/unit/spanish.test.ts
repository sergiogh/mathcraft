import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import "@/engine/families";
import { families, instantiate } from "@/engine/registry";
import { SKILLS } from "@/curriculum/skills";
import { UNITS } from "@/curriculum/units";
import { CHALLENGES } from "@/curriculum/challenges";
import { RANKS } from "@/engine/xp";
import { BADGES } from "@/engine/badges";
import { BLUEPRINTS } from "@/engine/exams";
import { LESSONS } from "@/engine/lessons";
import { feedbackFor, diagnose } from "@/engine/diagnose";
import type { ExercisePrivate } from "@/engine/types";

/**
 * English words that never occur in Spanish text. Words valid in both ("no", "a", "total", "base", "final", "error", "sprint")
 * are excluded on purpose.
 */
const EN = [
  "the", "and", "of", "to", "is", "are", "was", "which", "what", "how", "many", "much", "write", "calculate", "find", "your", "you",
  "with", "for", "from", "each", "this", "that", "these", "those", "yes", "true", "false", "answer", "correct", "wrong", "try", "again",
  "first", "then", "left", "right", "when", "where", "why", "there", "it", "its", "not", "be", "has", "have", "can", "cannot", "more",
  "less", "than", "same", "between", "into", "per", "every", "after", "before", "only", "all", "one", "two", "three", "check", "step",
  "steps", "number", "numbers", "fraction", "fractions", "whole", "times", "divided", "by", "minus", "plus", "equals", "remainder",
  "quotient", "simplify", "round", "nearest", "tenths", "hundredths", "thousandths", "units", "figure", "pattern", "rule", "price",
  "cost", "costs", "pays", "buys", "left over", "how many", "please", "start", "next", "hint", "solution", "exam", "test", "practice",
  "mission", "streak", "progress", "today", "settings", "sign", "password", "student", "guardian", "family", "save", "cancel", "delete",
  "back", "open", "close", "loading", "error:", "something went wrong", "not found", "invalid", "request", "enter", "again.",
];
const RE = new RegExp(`(^|[^\\p{L}])(${EN.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=$|[^\\p{L}])`, "iu");
const english = (s: string) => RE.exec(s)?.[2] ?? null;

/** Every string a learner sees from one generated exercise. */
function visibleText(e: ExercisePrivate): string[] {
  const out: string[] = [e.prompt, ...e.hints, ...e.workedSolution];
  if (e.answerFormat) out.push(e.answerFormat);
  if (e.unit) out.push(e.unit);
  for (const c of e.choices ?? []) out.push(c.text);
  for (const i of e.items ?? []) out.push(i.text);
  for (const p of e.parts ?? []) {
    out.push(p.label);
    if (p.unit) out.push(p.unit);
    for (const c of p.choices ?? []) out.push(c.text);
    for (const i of p.items ?? []) out.push(i.text);
  }
  if (e.visual?.kind === "table") out.push(...e.visual.header, ...e.visual.rows.flat());
  return out.filter((s) => typeof s === "string" && s.length > 0);
}

describe("everything a learner reads is Spanish", () => {
  test("generated exercises: prompts, hints, solutions, options, labels", () => {
    const bad: string[] = [];
    for (const f of families()) for (const level of f.levels) for (const variant of f.variants) for (let i = 0; i < 20; i++) {
      const e = instantiate(f.id, level, `es${i}`, variant);
      for (const s of visibleText(e)) { const w = english(s); if (w) bad.push(`${f.id} L${level} ${variant}: «${w}» in "${s}"`); }
    }
    expect([...new Set(bad)].slice(0, 40)).toEqual([]);
  });

  test("catalogue: skills, units, islands, challenges, ranks, badges, papers, lessons", () => {
    const strings: [string, string][] = [
      ...SKILLS.map((s) => [s.id, s.name] as [string, string]),
      ...UNITS.flatMap((u) => [[u.id, u.name], [u.id, u.island]] as [string, string][]),
      ...CHALLENGES.map((c) => [c.id, c.name] as [string, string]),
      ...RANKS.map((r) => ["rank", r.name] as [string, string]),
      ...Object.entries(BADGES).flatMap(([k, b]) => [[k, b.name], [k, b.description]] as [string, string][]),
      ...BLUEPRINTS.map((b) => [b.id, b.name] as [string, string]),
      ...Object.values(LESSONS).flatMap((l) => [l.title, l.rule, l.issue, l.ojo, ...l.steps].map((s) => [l.tag, s] as [string, string])),
    ];
    const bad = strings.flatMap(([k, s]) => { const w = english(s); return w ? [`${k}: «${w}» in "${s}"`] : []; });
    expect(bad).toEqual([]);
  });

  test("feedback copy after an answer", () => {
    const msgs = ["reduce", "format_integer", "thousands_separator", "format_decimal", "unit"] as const;
    const out: string[] = [];
    for (const message of msgs) {
      for (const g of [
        { correct: false, formOk: false, score: 0, message },
        { correct: false, formOk: true, invalid: true, score: 0, message },
        { correct: true, formOk: true, score: 1 },
        { correct: false, formOk: true, score: 0 },
      ] as never[]) {
        const f = feedbackFor(g, diagnose(g));
        out.push(...[f.praise, f.issue, f.rule, ...f.steps].filter((x): x is string => Boolean(x)));
      }
    }
    expect(out.map((s) => [english(s), s]).filter(([w]) => w)).toEqual([]);
  });

  test("server error messages shown to users", () => {
    const files = walk("src/server").concat(walk("app/api"));
    const bad: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/new (?:BadRequest|Unauthorized|Forbidden|NotFound|Conflict|Gone|CustomQuestionError)\(\s*"([^"]+)"/g)) {
        const w = english(m[1]!); if (w) bad.push(`${f}: «${w}» in "${m[1]}"`);
      }
      for (const m of src.matchAll(/message: "([^"]+)"/g)) { const w = english(m[1]!); if (w) bad.push(`${f}: «${w}» in "${m[1]}"`); }
    }
    expect(bad).toEqual([]);
  });

  test("UI source: text nodes and user-facing attributes", () => {
    const files = walk("app").concat(walk("src/ui"), walk("src/client")).filter((f) => /\.(tsx|ts)$/.test(f) && !f.includes("/api/"));
    const bad: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      const texts = [
        // Text between tags. Skip spans that are TypeScript (generics, arrows, calls) rather than JSX text.
        ...[...src.matchAll(/>([^<>{}]*\p{L}{3,}[^<>{}]*)</gu)].map((m) => m[1]!).filter((t) => !/[();=]|\bconst\b|\breturn\b|\bFROM\b/.test(t)),
        ...[...src.matchAll(/(?<![\w-])(?:aria-label|placeholder|title|label|alt|description|name|busyLabel|summary)(?:=|:)\s*["']([^"']*\s[^"']*)["']/g)].map((m) => m[1]!),
        ...[...src.matchAll(/(?:confirm|alert|setError|setOk|setProbeResult)\(\s*[`"]([^`"]+)[`"]/g)].map((m) => m[1]!),
      ];
      for (const s of texts) { const w = english(s); if (w && s.trim().split(/\s+/).length >= 2) bad.push(`${f}: «${w}» in "${s.trim().slice(0, 80)}"`); }
    }
    expect(bad.slice(0, 60)).toEqual([]);
  });

  test("document language, manifest and offline page", () => {
    expect(fs.readFileSync("app/layout.tsx", "utf8")).toContain('lang="es"');
    const man = fs.readFileSync("app/manifest.ts", "utf8");
    expect(man).toContain('lang: "es"');
    const off = fs.readFileSync("public/offline.html", "utf8");
    expect(off).toContain('lang="es"');
    expect(english(off.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "))).toBeNull();
  });
});

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

/** The school writes products with "·" and divisions with ":". Never × or ÷ in anything a learner reads. */
describe("school notation: · and :", () => {
  const SYM = /[×÷]/;
  test("generated exercises, including their math", () => {
    const bad: string[] = [];
    for (const f of families()) for (const level of f.levels) for (const variant of f.variants) for (let i = 0; i < 20; i++) {
      const e = instantiate(f.id, level, `nt${i}`, variant);
      const all = [...visibleText(e), e.math ?? "", ...(e.choices ?? []).map((c) => c.math ?? ""), ...(e.items ?? []).map((c) => c.math ?? ""),
        ...(e.parts ?? []).flatMap((p) => [p.math ?? "", ...(p.choices ?? []).map((c) => c.math ?? "")])];
      for (const s of all) if (SYM.test(s)) bad.push(`${f.id} L${level} ${variant}: "${s.slice(0, 80)}"`);
    }
    expect([...new Set(bad)].slice(0, 30)).toEqual([]);
  });
  test("catalogue, lessons and UI source", () => {
    const strings = [
      ...SKILLS.map((s) => s.name), ...CHALLENGES.map((c) => c.name), ...BLUEPRINTS.map((b) => b.name),
      ...Object.values(LESSONS).flatMap((l) => [l.title, l.rule, l.issue, ...l.steps]),
    ].filter((s) => SYM.test(s));
    expect(strings).toEqual([]);
    const ui = walk("app").concat(walk("src/ui")).filter((f) => SYM.test(fs.readFileSync(f, "utf8")) && !f.endsWith("speak.ts"));
    expect(ui).toEqual([]);
  });
});
