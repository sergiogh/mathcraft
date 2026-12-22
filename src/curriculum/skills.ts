import { UNIT_BY_ID, UNITS, type UnitId } from "./units";
export { UNITS, UNIT_BY_ID, type UnitId };

export type Skill = {
  id: string;
  unit: UnitId;
  name: string;
  prerequisites: string[];
  priority: number;
  enabledDefault: boolean;
  /** False for word problems, explanations and long division: never ranked by speed. */
  timed: boolean;
  contentVersion: number;
  order: number;
};

export const CATALOG_VERSION = 3;

type Row = [id: string, name: string, prereqs: string[], timed?: boolean];

const ROWS: Row[] = [
  ["NAT.tables", "Tablas del 2 al 12", []],
  ["NAT.mental", "Suma y resta mental", []],
  ["NAT.decompose", "Descomposición de números", ["NAT.mental"]],
  ["NAT.mul", "Multiplicación", ["NAT.tables"]],
  ["NAT.divide", "División exacta", ["NAT.tables"]],
  ["NAT.remainder", "División larga con resto", ["NAT.divide"], false],
  ["NAT.estimate", "Estimación y comprobación inversa", ["NAT.mul", "NAT.divide"]],

  ["INT.order", "Recta numérica y orden", ["NAT.mental"]],
  ["INT.opposite", "Opuestos", ["INT.order"]],
  ["INT.add", "Suma de enteros", ["INT.order"]],
  ["INT.sub", "Resta de enteros", ["INT.add"]],
  ["INT.dblneg", "Doble signo negativo", ["INT.sub"]],
  ["INT.mul", "Producto de enteros", ["INT.add", "NAT.tables"]],
  ["INT.div", "Cociente de enteros", ["INT.mul", "NAT.divide"]],
  ["INT.mixed", "Operaciones combinadas con enteros", ["INT.dblneg", "INT.div"]],

  ["POW.repeated", "Potencia como producto repetido", ["NAT.tables"]],
  ["POW.value", "Notación y valor de una potencia", ["POW.repeated"]],
  ["POW.samebase", "Misma base: producto y cociente", ["POW.value"]],
  ["POW.nested", "Potencia de una potencia", ["POW.samebase"]],
  ["POW.sign", "Base negativa y signo exterior", ["POW.value", "INT.mul"]],
  ["POW.root", "Cuadrados y raíces exactas", ["POW.value"]],

  ["ORD.paren", "Primero los paréntesis", ["NAT.mental", "NAT.mul"]],
  ["ORD.powers", "Potencias en expresiones", ["ORD.paren", "POW.value"]],
  ["ORD.chain", "Multiplicaciones y divisiones de izquierda a derecha", ["NAT.divide"]],
  ["ORD.addsub", "+ y − de izquierda a derecha", ["INT.sub"]],
  ["ORD.tree", "Árboles de expresión", ["ORD.paren", "ORD.chain"]],

  ["DIV.multiples", "Múltiplos y divisores", ["NAT.tables"]],
  ["DIV.rules", "Criterios de divisibilidad (2, 3, 5, 9, 10)", ["NAT.divide"]],
  ["DIV.primes", "Números primos", ["DIV.rules"]],
  ["DIV.factor", "Descomposición en factores primos", ["DIV.primes"]],
  ["DIV.gcd2", "m.c.d. de dos números", ["DIV.factor"]],
  ["DIV.gcd3", "m.c.d. de tres números", ["DIV.gcd2"]],
  ["DIV.lcm2", "m.c.m. de dos números", ["DIV.factor"]],
  ["DIV.lcm3", "m.c.m. de tres números", ["DIV.lcm2"]],
  ["DIV.choose", "¿m.c.d. o m.c.m.?", ["DIV.gcd2", "DIV.lcm2"], false],

  ["FRA.parts", "Parte de un todo", []],
  ["FRA.equiv", "Fracciones equivalentes", ["FRA.parts", "NAT.tables"]],
  ["FRA.reduce", "Simplificación de fracciones", ["FRA.equiv", "DIV.gcd2"]],
  ["FRA.compare", "Comparación de fracciones", ["FRA.equiv"]],
  ["FRA.addsame", "Suma y resta con igual denominador", ["FRA.parts"]],
  ["FRA.add", "Suma con distinto denominador", ["FRA.addsame", "FRA.equiv"]],
  ["FRA.sub", "Resta con distinto denominador", ["FRA.add"]],
  ["FRA.mul", "Producto de fracciones", ["FRA.parts", "NAT.tables"]],
  ["FRA.div", "Cociente de fracciones", ["FRA.mul"]],
  ["FRA.pow", "Potencia de una fracción", ["FRA.mul", "POW.sign"]],
  ["FRA.mixed", "Operaciones combinadas con fracciones", ["FRA.add", "FRA.mul", "ORD.paren"]],
  ["FRA.quantity", "Fracción de una cantidad", ["FRA.mul"]],

  ["DEC.place", "Valor posicional: décimas, centésimas, milésimas", []],
  ["DEC.zero", "Ceros a la derecha", ["DEC.place"]],
  ["DEC.order", "Comparar y ordenar decimales", ["DEC.place"]],
  ["DEC.line", "Decimales en la recta numérica", ["DEC.order"]],
  ["DEC.round", "Redondeo de decimales", ["DEC.place"]],
  ["DEC.estimate", "Estimación con decimales", ["DEC.round"]],
  ["DEC.add", "Suma de decimales", ["DEC.place"]],
  ["DEC.sub", "Resta de decimales", ["DEC.add"]],
  ["DEC.scale", "Multiplicar y dividir por 10, 100, 1000", ["DEC.place"]],
  ["DEC.mul", "Producto de decimales", ["DEC.scale", "NAT.mul"]],
  ["DEC.divint", "División de un decimal entre un entero", ["DEC.scale", "NAT.divide"]],
  ["DEC.divdec", "División entre un decimal", ["DEC.divint"]],
  ["DEC.mixed", "Operaciones combinadas con decimales", ["DEC.mul", "DEC.add", "ORD.paren"]],
  ["DEC.convert", "De decimal a fracción irreducible", ["DEC.place", "FRA.reduce"]],
  ["DEC.fromfrac", "De fracción a decimal", ["FRA.equiv", "DEC.divint"]],
  ["DEC.money", "Dinero y medidas", ["DEC.add", "DEC.mul"]],

  ["PAT.table", "Tablas de patrones", ["NAT.mental"]],
  ["PAT.linear", "Secuencias lineales", ["PAT.table"]],
  ["PAT.quadratic", "Secuencias cuadráticas sencillas", ["PAT.table", "POW.value"]],
  ["PAT.rule", "Regla con n", ["PAT.linear"]],
  ["PAT.predict", "Predecir términos", ["PAT.rule"]],
  ["PAT.inverse", "¿Qué figura da este valor?", ["PAT.rule"]],
  ["PAT.possible", "¿Posible o imposible? Justifícalo", ["PAT.inverse"], false],

  ["APP.data", "Elegir los datos útiles", [], false],
  ["APP.operation", "Elegir la operación", ["APP.data"], false],
  ["APP.units", "Unidades", ["APP.data"], false],
  ["APP.estimate", "Estimar resultados", ["NAT.estimate"], false],
  ["APP.multistep", "Problemas de varios pasos", ["APP.operation"], false],
  ["APP.sharing", "Repartos y coincidencias", ["APP.operation", "DIV.choose"], false],
  ["APP.prices", "Precios y medidas", ["APP.operation", "DEC.money"], false],

  ["COM.steps", "Razonamiento paso a paso", [], false],
  ["COM.equality", "Igualdades válidas", ["COM.steps"], false],
  ["COM.error", "Encontrar el primer error", ["COM.steps"], false],
  ["COM.rule", "Explicar una regla", ["COM.steps"], false],
  ["COM.validate", "Comprobar un resultado", ["COM.steps"], false],

  ["ARI.tables", "Tablas y sus divisiones", []],
  ["ARI.mul21", "Multiplicar por una cifra", []],
  ["ARI.div", "División exacta mental", []],
  ["ARI.scale", "Por y entre 10, 100 y 1000", []],
  ["ARI.double", "Dobles y mitades", []],
  ["ARI.tricks", "Trucos: por 5, 25, 11, 9 y 4", []],
  ["ARI.squares", "Cuadrados y raíces", []],
  ["ARI.signs", "Producto y cociente con signo", []],
  ["ARI.addsub", "Suma y resta con llevadas", []],
  ["ARI.mixed", "Operaciones mixtas rápidas", []],
];

export const SKILLS: Skill[] = ROWS.map(([id, name, prerequisites, timed], order) => {
  const unit = id.split(".")[0] as UnitId;
  return {
    id,
    unit,
    name,
    prerequisites,
    priority: UNIT_BY_ID.get(unit)!.priority,
    enabledDefault: true,
    timed: timed ?? true,
    contentVersion: CATALOG_VERSION,
    order,
  };
});

export const SKILL_BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

/** §4.1 fixture family ids that are not themselves skill ids. */
export const FIXTURE_FAMILY_SKILL: Record<string, string> = {
  "INT.muldiv": "INT.div",
  "ORD.compare": "ORD.paren",
  "DIV.gcdlcm": "DIV.gcd2",
  "DIV.three": "DIV.lcm3",
  "DEC.convert2": "DEC.fromfrac",
  "PAT.square": "PAT.quadratic",
  "PAT.rect": "PAT.quadratic",
};

export function skillsOfUnit(unit: UnitId): Skill[] {
  return SKILLS.filter((s) => s.unit === unit);
}
