import type { RationalJSON } from "@/math/rational";

export type Difficulty = 1 | 2 | 3 | 4;

export type Interaction =
  | "number" | "fraction" | "order" | "choice" | "multi" | "qr" | "factorization" | "expression" | "steps" | "truefalse";

export type NumberRequire = "integer" | "decimal" | "reducedFraction" | "any";

export type NumberSpec = { kind: "number"; value: RationalJSON; require?: NumberRequire; unit?: string };
export type SimpleSpec =
  | NumberSpec
  | { kind: "order"; itemIds: string[] }
  | { kind: "choice"; choiceIds: string[]; exactSet: boolean }
  | { kind: "quotientRemainder"; quotient: string; remainder: string; divisor: string }
  | { kind: "factorization"; factors: { prime: string; exp: number }[] }
  | { kind: "expression"; grammar: "monomial" | "linearN" | "quadraticN"; canonicalCoefficients: RationalJSON[] };

/** Expected value of a step derived from the learner's own earlier step (guided practice carry-forward). */
export type Carry = { from: string; op: "add" | "sub" | "mul" | "div" | "rsub" | "rdiv"; operand: RationalJSON };

export type StepSpecPart = { id: string; spec: SimpleSpec; points: number; carry?: Carry };
export type AnswerSpec = SimpleSpec | { kind: "steps"; parts: StepSpecPart[] };

export type Choice = { id: string; text: string; math?: string };
export type OrderItem = { id: string; text: string; math?: string };

/** Public description of a step part (no spec). */
export type PublicPart = {
  id: string;
  label: string;
  interaction: Exclude<Interaction, "steps">;
  points: number;
  choices?: Choice[];
  items?: OrderItem[];
  unit?: string;
  math?: string;
};

export type ErrorTag =
  | "CON_FRAC_ADD_DEN" | "CON_FRAC_DIV_INVERSE" | "CON_FRAC_NOT_REDUCED"
  | "CON_POWER_MULT" | "CON_POWER_QUOTIENT" | "CON_POWER_NESTED"
  | "CON_SIGN" | "CON_PRECEDENCE"
  | "CON_DEC_ALIGN" | "CON_DEC_COMPARE" | "CON_DEC_SCALE" | "CON_DEC_ROUND"
  | "CON_GCD_LCM_SWAP" | "CON_REMAINDER"
  | "READ_WRONG_DATA" | "READ_WRONG_OPERATION"
  | "CAL_ARITHMETIC" | "COM_MISSING_STEP" | "COM_UNIT" | "UNKNOWN";

export const CONCEPTUAL_TAGS: ErrorTag[] = [
  "CON_FRAC_ADD_DEN", "CON_FRAC_DIV_INVERSE", "CON_FRAC_NOT_REDUCED", "CON_POWER_MULT", "CON_POWER_QUOTIENT", "CON_POWER_NESTED",
  "CON_SIGN", "CON_PRECEDENCE", "CON_DEC_ALIGN", "CON_DEC_COMPARE", "CON_DEC_SCALE", "CON_DEC_ROUND", "CON_GCD_LCM_SWAP", "CON_REMAINDER",
];

/**
 * A known wrong answer. candidate is: RationalJSON for number specs, string[] of ids for choice/order,
 * {quotient, remainder} for qr. partId targets a step part.
 */
export type ErrorSignature = { tag: ErrorTag; candidate: unknown; partId?: string };

/** Optional picture rendered next to the prompt. */
export type Visual =
  | { kind: "bar"; parts: number; shaded: number; bars?: number }
  | { kind: "numberline"; from: string; to: string; ticks: number; mark?: number; labels?: boolean }
  | { kind: "pattern"; shape: "chairs" | "square" | "rect"; figures: number[] }
  | { kind: "table"; header: string[]; rows: string[][] };

export type ExercisePublic = {
  instanceId: string;
  templateId: string;
  familyId: string;
  contentVersion: number;
  skillIds: string[];
  difficulty: Difficulty;
  prompt: string;
  /** JSON-serialized MathNode. */
  math?: string;
  choices?: Choice[];
  items?: OrderItem[];
  parts?: PublicPart[];
  interaction: Interaction;
  unit?: string;
  hintCount: number;
  estimatedSeconds: number;
  timed: boolean;
  /** Format the answer must have, shown to the learner, e.g. "irreducible fraction". */
  answerFormat?: string;
  visual?: Visual;
};

export type ExercisePrivate = ExercisePublic & {
  /** Real template key "<family>:<variant>". The public templateId is an opaque hash of it. */
  templateKey: string;
  seed: string;
  params: Record<string, unknown>;
  answer: AnswerSpec;
  workedSolution: string[];
  hints: string[];
  errorSignatures: ErrorSignature[];
  fingerprint: string;
};

/** Learner inputs (validated server-side). */
export type TextInput = { text: string };
export type IdsInput = { ids: string[] };
export type QrInput = { quotient: string; remainder: string };
export type SimpleInput = TextInput | IdsInput | QrInput;
export type StepsInput = { parts: Record<string, SimpleInput> };
export type AnswerInput = SimpleInput | StepsInput;
