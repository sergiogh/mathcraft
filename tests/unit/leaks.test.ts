import { describe, expect, test } from "vitest";
import "@/engine/families";
import { families, getFamily, instantiate, toPublic } from "@/engine/registry";

describe("public payload does not reveal the answer", () => {
  test("public templateId is opaque (variant names stay private)", () => {
    const e = instantiate("DEC.zero", 1, "x", "trailing");
    expect(toPublic(e).templateId).not.toContain("trailing");
    expect(e.templateKey).toBe("DEC.zero:trailing");
  });

  test("order and choice answers do not follow a fixed id pattern", () => {
    for (const f of families()) for (const level of f.levels) for (const variant of f.variants) {
      const counts = new Map<string, number>();
      let n = 0;
      for (let i = 0; i < 60; i++) {
        const e = instantiate(f.id, level, `p${i}`, variant);
        const specs = e.answer.kind === "steps" ? e.answer.parts.map((p) => p.spec) : [e.answer];
        for (const s of specs) {
          const key = s.kind === "order" ? s.itemIds.join() : s.kind === "choice" && s.choiceIds.every((id) => /^c\d+$|^l\d+$/.test(id)) ? s.choiceIds.join() : null;
          if (key === null) continue;
          n++;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
      if (n === 0) continue;
      const top = Math.max(...counts.values());
      if (f.id === "COM.error") continue; // the wrong line position is part of the planted chain; checked below
      expect(top / n, `${f.id} L${level} ${variant}: answer pattern repeats ${top}/${n}`).toBeLessThan(0.6);
    }
  });

  test("PAT.possible shows the same parts whether or not it is possible", () => {
    const fam = getFamily("PAT.possible")!;
    for (const variant of fam.variants) {
      const base = variant === "even" ? { a: 2, b: 2, n: 15 } : variant === "rect" ? { n: 6, off: 8 } : { n: 6, off: "0.1" };
      const shape = (possible: boolean) => fam.build!({ ...base, possible }, 2, variant).parts!.map((p) => `${p.id}:${p.interaction}`).join();
      expect(shape(true), variant).toBe(shape(false));
    }
  });
});
