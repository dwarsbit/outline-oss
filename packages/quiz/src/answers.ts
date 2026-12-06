import type { QuizMasterAnswer, QuizMasterQuestion } from "@scholarkit/contracts";
import type { Stroke } from "./sketch";

/** An answer as the student is giving it: the answer's shape, number as typed. */
export type Draft =
  | Exclude<QuizMasterAnswer, { kind: "number" | "sketch" }>
  | { kind: "number"; text: string }
  /** The strokes, kept to draw on, and the picture of the canvas made after each one. */
  | { kind: "sketch"; strokes: Stroke[]; png: string };

/** A question's answer before the student has done anything. */
export function emptyDraft(question: QuizMasterQuestion): Draft {
  switch (question.kind) {
    case "choice":
      return { kind: "choice", picked: [] };
    case "number":
      return { kind: "number", text: "" };
    case "equation":
      return { kind: "equation", latex: "" };
    case "sketch":
      return { kind: "sketch", strokes: [], png: "" };
    case "label":
      return {
        kind: "label",
        placed: Array.from({ length: question.gaps }, () => null),
      };
    case "order":
      return { kind: "order", order: question.items.map((_, n) => n) };
    case "match":
      return { kind: "match", matched: question.left.map(() => null) };
    case "short":
      return { kind: "short", text: "" };
  }
}

/**
 * A number as people type it: a comma or a point for the decimals, spaces or thin spaces between
 * thousands, a minus sign, and an exponent as 1.5e6 or 1.5 × 10^6. Null when it isn't one.
 */
export function parseNumber(text: string): number | null {
  let s = text
    .trim()
    .replace(/[\s\u00a0\u2009\u202f]/g, "")
    .replace(/[\u2212\u2013]/g, "-");
  s = s.replace(/(?:[×x*·]10\^?)(-?\d+)$/i, "e$1");
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?(e-?\d+)?$/i.test(s)) s = s.replace(/,/g, "");
  else if (/^-?\d{1,3}(\.\d{3})+(,\d+)?(e-?\d+)?$/i.test(s) && s.includes(","))
    s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/** The answer to send, or null while the draft isn't one yet. */
export function answerOf(draft: Draft): QuizMasterAnswer | null {
  switch (draft.kind) {
    case "choice":
      return draft.picked.length ? draft : null;
    case "number": {
      const value = parseNumber(draft.text);
      return value === null ? null : { kind: "number", value };
    }
    case "equation":
      return draft.latex.trim() ? draft : null;
    case "sketch":
      return draft.png && draft.strokes.length
        ? { kind: "sketch", png: draft.png }
        : null;
    case "label":
      return draft.placed.some((one) => one !== null) ? draft : null;
    case "order":
      return draft;
    case "match":
      return draft.matched.some((one) => one !== null) ? draft : null;
    case "short":
      return draft.text.trim() ? { kind: "short", text: draft.text.trim() } : null;
  }
}
