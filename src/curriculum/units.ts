export type UnitId = "NAT" | "INT" | "ORD" | "DIV" | "POW" | "FRA" | "DEC" | "PAT" | "APP" | "COM" | "ARI";

export type Unit = { id: UnitId; name: string; island: string; initial: "high" | "critical" | "new" | "strength"; priority: number };

export const UNITS: Unit[] = [
  { id: "NAT", name: "Números naturales", island: "Puerto de los Números", initial: "high", priority: 0.8 },
  { id: "INT", name: "Números enteros", island: "Arrecife Bajo Cero", initial: "high", priority: 0.8 },
  { id: "ORD", name: "Jerarquía de operaciones", island: "Faro del Orden", initial: "critical", priority: 1 },
  { id: "DIV", name: "Divisibilidad", island: "Bosque de los Factores", initial: "high", priority: 0.8 },
  { id: "POW", name: "Potencias y raíces", island: "Picos de las Potencias", initial: "critical", priority: 1 },
  { id: "FRA", name: "Fracciones", island: "Cascadas de las Fracciones", initial: "critical", priority: 1 },
  { id: "DEC", name: "Números decimales", island: "Delta Decimal", initial: "new", priority: 0.9 },
  { id: "PAT", name: "Patrones y secuencias", island: "Acantilados de los Patrones", initial: "strength", priority: 0.4 },
  { id: "APP", name: "Resolución de problemas", island: "Villa del Mercado", initial: "critical", priority: 1 },
  { id: "COM", name: "Razonamiento y comunicación", island: "Cresta del Razonamiento", initial: "high", priority: 0.8 },
  { id: "ARI", name: "Cálculo rápido", island: "Volcán del Cálculo", initial: "high", priority: 0.6 },
];

export const UNIT_BY_ID = new Map(UNITS.map((u) => [u.id, u]));
