import type { ExercisePublic } from "@/engine/types";
import { MathView, parseMath } from "@/ui/math/MathView";
import { VisualView } from "./VisualView";

export function Prompt({ ex }: { ex: ExercisePublic }) {
  const node = parseMath(ex.math);
  return (
    <div className="prompt">
      <p className="prompt-text">{ex.prompt}</p>
      {node && <div className="prompt-math"><MathView node={node} block /></div>}
      {ex.visual && <VisualView v={ex.visual} />}
      {ex.answerFormat && <p className="muted small">Responde así: {ex.answerFormat}</p>}
    </div>
  );
}
