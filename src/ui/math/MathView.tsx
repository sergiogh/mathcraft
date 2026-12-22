import { toMathML, type MathNode } from "./ast";
import { speak } from "./speak";

/** Accessible MathML renderer. MathML Core is supported by Safari, Chrome ≥109 and Firefox. */
export function MathView({ node, block = false, className }: { node: MathNode; block?: boolean; className?: string }) {
  const html = `<math display="${block ? "block" : "inline"}">${toMathML(node)}</math>`;
  return (
    <span
      role="math"
      aria-label={speak(node)}
      className={className ?? (block ? "mq-math mq-math-block" : "mq-math")}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function parseMath(json: string | undefined): MathNode | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as MathNode;
  } catch {
    return null;
  }
}
