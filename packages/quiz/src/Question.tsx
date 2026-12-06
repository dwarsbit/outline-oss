import type { QuizMasterQuestion, QuizMasterResult } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { Lightbulb } from "lucide-react";
import type { Draft } from "./answers";
import { KINDS } from "./kinds";
import { Choice } from "./questions/Choice";
import { Equation } from "./questions/Equation";
import { Label } from "./questions/Label";
import { Match } from "./questions/Match";
import { NumberAnswer } from "./questions/Number";
import { Order } from "./questions/Order";
import { Short } from "./questions/Short";
import { Sketch } from "./questions/Sketch";
import { Show } from "./Show";
import { TextWithMath } from "./Tex";

/** The question's kind and what it is about, above the question. */
export function QuestionKind({
  question,
  about,
}: {
  question: QuizMasterQuestion;
  /** The topic, in a quiz over several. */
  about?: string;
}) {
  const { label, icon: Icon } = KINDS[question.kind];
  return (
    <div className="sk-quiz-kind">
      <Icon size={14} aria-hidden />
      <span>
        {about ? t("{kind} · {topic}", { kind: t(label), topic: about }) : t(label)}
      </span>
    </div>
  );
}

/** The question in words, then what the quiz master shows with it. */
export function QuestionPrompt({ question }: { question: QuizMasterQuestion }) {
  return (
    <>
      <p className="sk-quiz-prompt">
        <TextWithMath text={question.prompt} />
      </p>
      <Show show={question.show} />
    </>
  );
}

/** The question's hint, once the student asks for it. */
export function Hint({ hint }: { hint: string }) {
  return (
    <div className="sk-quiz-hint">
      <Lightbulb size={15} aria-hidden />
      <span>
        <TextWithMath text={hint} />
      </span>
    </div>
  );
}

/** Where the student answers a question, in its kind's own way. */
export function AnswerInput({
  question,
  draft,
  onChange,
  disabled,
  result,
}: {
  question: QuizMasterQuestion;
  draft: Draft;
  onChange: (draft: Draft) => void;
  disabled?: boolean;
  /** After marking: shows the right answer where the answer was given. */
  result?: QuizMasterResult;
}) {
  const key = result?.key;
  if (question.kind === "choice" && draft.kind === "choice")
    return (
      <Choice
        choices={question.choices}
        multiple={question.multiple}
        picked={draft.picked}
        onChange={(picked) => onChange({ kind: "choice", picked })}
        disabled={disabled}
        answer={key?.kind === "choice" ? key : undefined}
      />
    );
  if (question.kind === "number" && draft.kind === "number")
    return (
      <NumberAnswer
        text={draft.text}
        unit={question.unit}
        onChange={(text) => onChange({ kind: "number", text })}
        disabled={disabled}
      />
    );
  if (question.kind === "equation" && draft.kind === "equation")
    return (
      <Equation
        latex={draft.latex}
        onChange={(latex) => onChange({ kind: "equation", latex })}
        disabled={disabled}
      />
    );
  if (question.kind === "sketch" && draft.kind === "sketch")
    return (
      <Sketch
        canvas={question.canvas}
        strokes={draft.strokes}
        onChange={(strokes, png) => onChange({ kind: "sketch", strokes, png })}
        disabled={disabled}
      />
    );
  if (question.kind === "label" && draft.kind === "label")
    return (
      <Label
        mermaid={question.mermaid}
        gaps={question.gaps}
        labels={question.labels}
        placed={draft.placed}
        onChange={(placed) => onChange({ kind: "label", placed })}
        disabled={disabled}
        answer={key?.kind === "label" ? key : undefined}
      />
    );
  if (question.kind === "order" && draft.kind === "order")
    return (
      <Order
        items={question.items}
        order={draft.order}
        onChange={(order) => onChange({ kind: "order", order })}
        disabled={disabled}
        answer={key?.kind === "order" ? key : undefined}
      />
    );
  if (question.kind === "match" && draft.kind === "match")
    return (
      <Match
        left={question.left}
        right={question.right}
        matched={draft.matched}
        onChange={(matched) => onChange({ kind: "match", matched })}
        disabled={disabled}
        answer={key?.kind === "match" ? key : undefined}
      />
    );
  if (question.kind === "short" && draft.kind === "short")
    return (
      <Short
        text={draft.text}
        onChange={(text) => onChange({ kind: "short", text })}
        disabled={disabled}
      />
    );
  return null;
}
