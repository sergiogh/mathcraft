import { expect, test } from "vitest";
import { rng } from "@/engine/prng";

test("same seed gives same sequence", () => {
  const a = rng("abc"); const b = rng("abc");
  const xs = Array.from({ length: 20 }, () => a.int(1, 100));
  expect(Array.from({ length: 20 }, () => b.int(1, 100))).toEqual(xs);
});
test("int is inclusive and in range; roughly uniform", () => {
  const r = rng("u"); const counts = new Map<number, number>();
  for (let i = 0; i < 6000; i++) { const x = r.int(1, 6); counts.set(x, (counts.get(x) ?? 0) + 1); }
  expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  for (const c of counts.values()) expect(c).toBeGreaterThan(800);
});
test("different seeds differ", () => {
  expect(rng("a").int(0, 1e9)).not.toBe(rng("b").int(0, 1e9));
});
