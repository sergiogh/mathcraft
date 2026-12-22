import type { ExercisePublic, PublicPart } from "@/engine/types";
import { MAIN } from "@/ui/inputs/types";

/** Every exercise is answered through one or more parts; simple ones have a single "main" part. */
export function partsOf(ex: ExercisePublic): PublicPart[] {
  if (ex.interaction === "steps" && ex.parts) return ex.parts;
  return [{ id: MAIN, label: "Tu respuesta", interaction: ex.interaction as PublicPart["interaction"], points: 1, choices: ex.choices, items: ex.items, unit: ex.unit }];
}
