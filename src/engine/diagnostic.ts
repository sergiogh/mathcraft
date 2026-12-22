import type { Difficulty } from "./types";

/** §6.1: 24 short items — 3 NAT, 3 INT/ORD, 3 DIV, 4 FRA, 3 POW, 5 DEC, 2 APP, 1 PAT. */
export const DIAGNOSTIC_BLUEPRINT: { skillId: string; level: Difficulty }[] = [
  { skillId: "NAT.tables", level: 1 }, { skillId: "NAT.divide", level: 2 }, { skillId: "NAT.remainder", level: 2 },
  { skillId: "INT.add", level: 1 }, { skillId: "INT.sub", level: 2 }, { skillId: "ORD.paren", level: 1 },
  { skillId: "DIV.factor", level: 1 }, { skillId: "DIV.gcd2", level: 1 }, { skillId: "DIV.lcm2", level: 1 },
  { skillId: "FRA.equiv", level: 1 }, { skillId: "FRA.add", level: 2 }, { skillId: "FRA.mul", level: 1 }, { skillId: "FRA.div", level: 1 },
  { skillId: "POW.value", level: 1 }, { skillId: "POW.samebase", level: 2 }, { skillId: "POW.sign", level: 1 },
  { skillId: "DEC.place", level: 1 }, { skillId: "DEC.order", level: 2 }, { skillId: "DEC.add", level: 2 }, { skillId: "DEC.mul", level: 1 }, { skillId: "DEC.convert", level: 1 },
  { skillId: "APP.data", level: 1 }, { skillId: "APP.units", level: 1 },
  { skillId: "PAT.linear", level: 1 },
];

/** The diagnostic can be split into two blocks of 12. */
export const DIAGNOSTIC_BLOCK = 12;
