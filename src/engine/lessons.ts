import type { ErrorTag } from "./types";

export type LessonVisual =
  | "fractionBars" | "numberLine" | "placeValue" | "decimalAlign" | "powerExpand" | "precedenceTree" | "factorTree" | "problemSystem" | "inverseCheck" | "rounding" | "remainder";

export type Lesson = {
  tag: ErrorTag;
  title: string;
  /** One-sentence rule, shown after a mistake. */
  rule: string;
  visual: LessonVisual;
  /** Worked example, step by step. */
  steps: string[];
  /** Short wording used when this misconception is detected with confidence. */
  issue: string;
  /** School-style warning ("Ojo: …") with a concrete example of the typical mistake. */
  ojo: string;
};

export const LESSONS: Record<ErrorTag, Lesson> = {
  CON_FRAC_ADD_DEN: {
    tag: "CON_FRAC_ADD_DEN", ojo: "Ojo: 2/3 + 1/4 no es 3/7. Los denominadores no se suman: pasa las dos a doceavos, 8/12 + 3/12 = 11/12.", title: "Las fracciones necesitan partes iguales", visual: "fractionBars",
    issue: "Parece que también se han sumado o restado los denominadores.",
    rule: "Solo se pueden sumar partes del mismo tamaño: primero busca un denominador común y luego suma los numeradores. El denominador se mantiene.",
    steps: ["3/4 + 1/6: los cuartos y los sextos son partes de distinto tamaño.", "m.c.m.(4, 6) = 12, así que usamos doceavos.", "3/4 = 9/12 y 1/6 = 2/12", "9/12 + 2/12 = 11/12 (no 4/10: ¡4/10 es menor que 3/4 solo!)"],
  },
  CON_FRAC_DIV_INVERSE: {
    tag: "CON_FRAC_DIV_INVERSE", ojo: "Ojo: 4/5 : 2/15 no es 8/75. Se multiplica por la inversa de la segunda: 4/5 · 15/2 = 6.", title: "Dividir entre una fracción", visual: "fractionBars",
    issue: "Dividir entre una fracción es multiplicar por el inverso, pero solo de la segunda fracción.",
    rule: "a/b : c/d = a/b · d/c. Da la vuelta solo a la segunda fracción, multiplica y simplifica.",
    steps: ["4/5 : 2/15", "= 4/5 · 15/2", "= 60/10 = 6", "Comprobación: 6 · 2/15 = 12/15 = 4/5 ✓"],
  },
  CON_FRAC_NOT_REDUCED: {
    tag: "CON_FRAC_NOT_REDUCED", ojo: "Ojo: 24/36 todavía se puede simplificar. Divide entre el m.c.d. (12) y queda 2/3.", title: "Simplifica hasta el final", visual: "factorTree",
    issue: "El valor es correcto, pero la fracción todavía se puede simplificar.",
    rule: "Divide numerador y denominador entre su m.c.d. Una fracción es irreducible cuando el m.c.d. es 1.",
    steps: ["54/72: m.c.d.(54, 72) = 18", "54 : 18 = 3 y 72 : 18 = 4", "54/72 = 3/4"],
  },
  CON_POWER_MULT: {
    tag: "CON_POWER_MULT", ojo: "Ojo: 5² no es 5 · 2 = 10. Es 5 · 5 = 25: el exponente dice cuántas veces se repite la base.", title: "Una potencia es una multiplicación repetida", visual: "powerExpand",
    issue: "Una potencia no es base · exponente, y al multiplicar potencias se suman los exponentes.",
    rule: "aⁿ significa a · a · … · a (n veces). Misma base: aᵐ · aⁿ = aᵐ⁺ⁿ.",
    steps: ["5³ = 5 · 5 · 5 = 125 (no 5 · 3 = 15)", "2⁵ · 2³ = 2⁵⁺³ = 2⁸"],
  },
  CON_POWER_QUOTIENT: {
    tag: "CON_POWER_QUOTIENT", ojo: "Ojo: en 2⁵ · 2³ : 2⁶ los exponentes se suman y se restan: 2⁵⁺³⁻⁶ = 2² = 4. No se multiplican.", title: "Dividir potencias", visual: "powerExpand",
    issue: "Al dividir potencias de la misma base, se restan los exponentes.",
    rule: "aᵐ : aⁿ = aᵐ⁻ⁿ. Escríbelo desarrollado para ver por qué: los factores comunes se cancelan.",
    steps: ["2⁶ : 2² = (2·2·2·2·2·2) : (2·2)", "= 2·2·2·2 = 2⁴ = 16"],
  },
  CON_POWER_NESTED: {
    tag: "CON_POWER_NESTED", ojo: "Ojo: (5²)³ es 5⁶, no 5⁵. En una potencia de una potencia los exponentes se multiplican.", title: "Potencia de una potencia", visual: "powerExpand",
    issue: "En una potencia de una potencia se multiplican los exponentes.",
    rule: "(aᵐ)ⁿ = aᵐ·ⁿ.",
    steps: ["(5²)³ = 5² · 5² · 5² = 5⁶", "(5²)³ : 5⁵ = 5⁶⁻⁵ = 5"],
  },
  CON_SIGN: {
    tag: "CON_SIGN", ojo: "Ojo: −8 + 5 − (−3) = −8 + 5 + 3 = 0. Restar un negativo es sumar, y (−2)⁴ no es lo mismo que −2⁴.", title: "Cuidado con los signos", visual: "numberLine",
    issue: "Parece que se ha perdido un signo menos por el camino.",
    rule: "Mantén cada signo pegado a su número. a − (−b) = a + b. Signos iguales dan +, signos distintos dan −.",
    steps: ["−8 + 5 − (−3)", "= −8 + 5 + 3", "= −3 + 3 = 0", "En la recta numérica: empieza en −8, avanza 5 a la derecha y luego 3 más."],
  },
  CON_PRECEDENCE: {
    tag: "CON_PRECEDENCE", ojo: "Ojo: 3 · 3² no es 9². Primero la potencia (3² = 9) y después la multiplicación (3 · 9 = 27).", title: "Jerarquía de operaciones", visual: "precedenceTree",
    issue: "Parece que las operaciones se han hecho en otro orden.",
    rule: "Paréntesis → potencias y raíces → multiplicaciones y divisiones de izquierda a derecha → sumas y restas de izquierda a derecha.",
    steps: ["18 − 4 · 3 = 18 − 12 = 6", "(18 − 4) · 3 = 14 · 3 = 42", "24 : 6 · 2 = 4 · 2 = 8 (de izquierda a derecha)"],
  },
  CON_DEC_ALIGN: {
    tag: "CON_DEC_ALIGN", ojo: "Ojo: para sumar 3,5 + 1,25 coloca la coma debajo de la coma: 3,50 + 1,25 = 4,75.", title: "Alinea las comas", visual: "decimalAlign",
    issue: "Parece que las cifras se han alineado por la derecha en vez de por la coma.",
    rule: "Escribe los números con las comas en la misma columna. Rellena los huecos con ceros.",
    steps: ["7,08 + 2,7", "  7,08", "+ 2,70", "= 9,78"],
  },
  CON_DEC_COMPARE: {
    tag: "CON_DEC_COMPARE", ojo: "Ojo: 0,8 es mayor que 0,75. Compara cifra a cifra desde las décimas: 8 décimas > 7 décimas.", title: "Más cifras no es más grande", visual: "placeValue",
    issue: "Tener más cifras decimales no hace que un número sea mayor.",
    rule: "Compara posición a posición desde la izquierda: unidades, décimas, centésimas. Añade ceros para que ambos tengan la misma longitud.",
    steps: ["0,9 y 0,099", "0,900 y 0,099", "9 décimas > 0 décimas, así que 0,9 > 0,099"],
  },
  CON_DEC_SCALE: {
    tag: "CON_DEC_SCALE", ojo: "Ojo: al multiplicar por 100 la coma se mueve 2 lugares a la derecha; al dividir, a la izquierda.", title: "¿Hacia dónde va la coma?", visual: "placeValue",
    issue: "Parece que la coma está en un lugar equivocado.",
    rule: "Estima primero el tamaño. · 10, 100, 1000 hace el número mayor; : lo hace menor. En un producto, cuenta los decimales de los dos factores.",
    steps: ["2,4 · 0,35: 24 · 35 = 840", "1 + 2 = 3 decimales → 0,840 = 0,84", "Estimación: 2 · 0,35 ≈ 0,7 ✓"],
  },
  CON_DEC_ROUND: {
    tag: "CON_DEC_ROUND", ojo: "Ojo: para redondear a las décimas mira solo la cifra de las centésimas: 2,46 → 2,5.", title: "Redondear", visual: "rounding",
    issue: "Fíjate en la cifra que va justo después del orden al que redondeas.",
    rule: "Conserva las cifras hasta el orden que quieres. Si la siguiente cifra es 5 o más, suma 1 a la última cifra que conservas.",
    steps: ["8,746 a las centésimas: conserva 8,74 | 6", "6 ≥ 5, así que se redondea hacia arriba: 8,75"],
  },
  CON_GCD_LCM_SWAP: {
    tag: "CON_GCD_LCM_SWAP", ojo: "Ojo: no confundas el m.c.d. con el m.c.m. Para comparar o sumar fracciones busca el m.c.m. de los denominadores.", title: "¿m.c.d. o m.c.m.?", visual: "factorTree",
    issue: "Parece que se han intercambiado el m.c.d. y el m.c.m.",
    rule: "m.c.d.: el mayor número que divide a ambos (repartir en grupos iguales). m.c.m.: el menor múltiplo común (cuando algo coincide).",
    steps: ["48 = 2⁴ · 3 y 72 = 2³ · 3²", "m.c.d. = 2³ · 3 = 24 (factores comunes con el menor exponente)", "m.c.m. = 2⁴ · 3² = 144 (todos los factores con el mayor exponente)"],
  },
  CON_REMAINDER: {
    tag: "CON_REMAINDER", ojo: "Ojo: el resto siempre es menor que el divisor. Si te sobra más, cabe una vez más.", title: "El resto es menor que el divisor", visual: "remainder",
    issue: "El resto debe ser menor que el divisor: el cociente todavía puede crecer.",
    rule: "dividendo = divisor · cociente + resto, con 0 ≤ resto < divisor. En los problemas, piensa qué significa el resto.",
    steps: ["437 : 12 = 36 y resto 5", "Comprobación: 12 · 36 + 5 = 437", "5 < 12 ✓"],
  },
  READ_WRONG_DATA: {
    tag: "READ_WRONG_DATA", ojo: "Ojo: 96 € de autobús entre 24 alumnos es 96 : 24 = 4 €. Comprueba entre qué número tienes que dividir y descarta el dato que no hace falta.", title: "Elige los datos correctos", visual: "problemSystem",
    issue: "Parece que aquí se ha usado un número distinto del que pide el problema.",
    rule: "Antes de calcular, di qué significa cada número. Usa las unidades: € : alumnos = € por alumno.",
    steps: ["¿Qué busco? El coste por alumno.", "¿Qué números necesito? El total del autobús (€) y el número de alumnos.", "96 € : 24 alumnos = 4 € por alumno (no 96 : 5)"],
  },
  READ_WRONG_OPERATION: {
    tag: "READ_WRONG_OPERATION", ojo: "Ojo: antes de calcular, di con palabras qué buscas. «Repartir» es dividir; «en total» suele ser sumar o multiplicar.", title: "¿Qué operación?", visual: "problemSystem",
    issue: "Quizá otra operación encaje mejor en esta situación.",
    rule: "Repartir a partes iguales → :. Grupos repetidos → ·. Juntar → +. Diferencia o lo que queda → −.",
    steps: ["Vuelve a leer la pregunta.", "Dilo con tus palabras: ¿estoy repartiendo, repitiendo, juntando o comparando?"],
  },
  CAL_ARITHMETIC: {
    tag: "CAL_ARITHMETIC", ojo: "Ojo: el planteamiento está bien, falla un cálculo. Repasa las tablas: 27 · 3 = 81.", title: "Revisa el cálculo", visual: "inverseCheck",
    issue: "El método parece correcto: puede haber un pequeño error de cálculo.",
    rule: "Comprueba con la operación inversa o con una estimación antes de entregar.",
    steps: ["¿735 : 15 = 49?", "Comprobación: 49 · 15 = 735 ✓"],
  },
  COM_MISSING_STEP: {
    tag: "COM_MISSING_STEP", ojo: "Ojo: no te pares antes de tiempo. Escribe cada paso en una línea y termina con el resultado.", title: "No te pares antes de tiempo", visual: "problemSystem",
    issue: "Parece un resultado intermedio: falta un paso más.",
    rule: "Vuelve a leer la pregunta: ¿tu número responde exactamente a lo que se pide?",
    steps: ["Qué busco → datos → operación → cálculo → unidad → comprobación."],
  },
  COM_UNIT: {
    tag: "COM_UNIT", ojo: "Ojo: el resultado lleva unidad (€, m, min…). Un número sin unidad no responde a la pregunta.", title: "Las unidades importan", visual: "problemSystem",
    issue: "Revisa la unidad de la respuesta.",
    rule: "La unidad te dice qué significa el número: metros, piezas, euros…",
    steps: ["5,4 m : 0,45 m = 12 → 12 piezas (no 12 m)"],
  },
  UNKNOWN: {
    tag: "UNKNOWN", ojo: "Ojo: compara tu respuesta con la solución línea a línea y busca el primer paso distinto.", title: "Vamos paso a paso", visual: "problemSystem",
    issue: "Vamos a comparar tu respuesta con la solución paso a paso.",
    rule: "Escribe cada paso en su propia línea y compruébalo antes de seguir.",
    steps: ["Mira la solución paso a paso y busca el primer paso que se diferencia del tuyo."],
  },
};
