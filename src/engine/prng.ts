import { createHash } from "node:crypto";

export interface Rng {
  /** Inclusive integer in [lo, hi]. */
  int(lo: number, hi: number): number;
  pick<T>(xs: readonly T[]): T;
  shuffle<T>(xs: readonly T[]): T[];
  chance(p: number): boolean;
  /** Pick k distinct elements. */
  sample<T>(xs: readonly T[], k: number): T[];
}

/** Deterministic sfc32 generator seeded from SHA-256(seed). Server-side only. */
export function rng(seed: string): Rng {
  const h = createHash("sha256").update(seed).digest();
  let a = h.readUInt32LE(0), b = h.readUInt32LE(4), c = h.readUInt32LE(8), d = h.readUInt32LE(12);
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  const self: Rng = {
    int(lo, hi) {
      if (hi < lo) throw new RangeError(`empty range ${lo}..${hi}`);
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick(xs) {
      if (xs.length === 0) throw new RangeError("pick from empty");
      return xs[Math.floor(next() * xs.length)]!;
    },
    shuffle(xs) {
      const out = [...xs];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
    chance: (p) => next() < p,
    sample(xs, k) { return self.shuffle(xs).slice(0, k); },
  };
  return self;
}
