/** Target seconds per correct answer for each "Cálculo rápido" (ARI) skill: what fluent mental arithmetic looks like. */
export const ARI_TARGET_SECONDS: Record<string, number> = {
  "ARI.tables": 3,
  "ARI.div": 5,
  "ARI.mul21": 8,
  "ARI.scale": 4,
  "ARI.double": 4,
  "ARI.tricks": 6,
  "ARI.squares": 4,
  "ARI.signs": 4,
  "ARI.addsub": 6,
  "ARI.mixed": 6,
};

export const ARI_SKILLS: string[] = Object.keys(ARI_TARGET_SECONDS);
