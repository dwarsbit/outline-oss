import type { QuizKind } from "@scholarkit/contracts";
import { msg } from "@scholarkit/i18n";
import {
  GitFork,
  Hash,
  ListChecks,
  ListOrdered,
  PenLine,
  Shuffle,
  Sigma,
  TextCursorInput,
  type LucideIcon,
} from "lucide-react";

/** Each kind of question: its name (translate with `t()` where shown) and icon. */
export const KINDS: Record<QuizKind, { label: string; icon: LucideIcon }> = {
  choice: { label: msg("Multiple choice"), icon: ListChecks },
  number: { label: msg("Number"), icon: Hash },
  equation: { label: msg("Equation"), icon: Sigma },
  sketch: { label: msg("Sketch"), icon: PenLine },
  label: { label: msg("Diagram"), icon: GitFork },
  order: { label: msg("Put in order"), icon: ListOrdered },
  match: { label: msg("Match"), icon: Shuffle },
  short: { label: msg("Short answer"), icon: TextCursorInput },
};

/** The order the kinds are offered in. */
export const KIND_ORDER: QuizKind[] = [
  "choice",
  "short",
  "number",
  "equation",
  "sketch",
  "label",
  "order",
  "match",
];
