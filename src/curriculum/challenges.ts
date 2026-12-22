import type { Difficulty } from "@/engine/types";

export type ChallengeScope = { familyId: string; level: Difficulty; variant?: string }[];
export type ChallengeDef = { id: string; version: number; name: string; type: "sprint"; scope: ChallengeScope; durations: number[]; scoringVersion: number };

const D = [60, 90, 120];
export const CHALLENGES: ChallengeDef[] = [
  // v2: the tables sprint also mixes in exact divisions (72 : 8). New version = new row in challenge_definitions and a fresh leaderboard.
  { id: "tables", version: 2, name: "Tablas del 2 al 12", type: "sprint", scope: [{ familyId: "NAT.tables", level: 1 }, { familyId: "NAT.tables", level: 1, variant: "divide" }], durations: D, scoringVersion: 1 },
  { id: "mental-add", version: 1, name: "Suma mental", type: "sprint", scope: [{ familyId: "NAT.mental", level: 1, variant: "add" }], durations: D, scoringVersion: 1 },
  { id: "integers", version: 1, name: "Suma y resta de enteros", type: "sprint", scope: [{ familyId: "INT.add", level: 1 }, { familyId: "INT.sub", level: 1 }], durations: D, scoringVersion: 1 },
  { id: "fraction-equiv", version: 1, name: "Fracciones equivalentes", type: "sprint", scope: [{ familyId: "FRA.equiv", level: 1 }], durations: D, scoringVersion: 1 },
  { id: "decimal-scale", version: 1, name: "Decimales por 10, 100 y 1000", type: "sprint", scope: [{ familyId: "DEC.scale", level: 1 }], durations: D, scoringVersion: 1 },
  { id: "mul-2x1", version: 1, name: "Multiplicaciones de 2 cifras por 1", type: "sprint", scope: [{ familyId: "ARI.mul21", level: 1 }, { familyId: "ARI.mul21", level: 2 }], durations: D, scoringVersion: 1 },
  { id: "exact-division", version: 1, name: "Divisiones exactas", type: "sprint", scope: [{ familyId: "ARI.div", level: 1, variant: "quotient" }, { familyId: "ARI.tables", level: 2, variant: "divide" }], durations: D, scoringVersion: 1 },
  { id: "doubles-halves", version: 1, name: "Dobles y mitades", type: "sprint", scope: [{ familyId: "ARI.double", level: 1 }, { familyId: "ARI.double", level: 2 }], durations: D, scoringVersion: 1 },
  { id: "mixed-calc", version: 1, name: "Cálculo mixto", type: "sprint", scope: [{ familyId: "ARI.tables", level: 2 }, { familyId: "ARI.mul21", level: 1 }, { familyId: "ARI.div", level: 1 }, { familyId: "ARI.scale", level: 1 }, { familyId: "ARI.addsub", level: 1 }, { familyId: "ARI.mixed", level: 1 }], durations: D, scoringVersion: 1 },
  { id: "squares", version: 1, name: "Cuadrados", type: "sprint", scope: [{ familyId: "POW.value", level: 1 }], durations: D, scoringVersion: 1 },
];
export const CHALLENGE_BY_ID = new Map(CHALLENGES.map((c) => [c.id, c]));
