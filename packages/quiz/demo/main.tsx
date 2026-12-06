// The demo page: every kind of question, answered and marked without a server.
// Run `pnpm demo`; ?dark shows dark mode, ?q=sketch one kind, ?marked shows the marks.

import type { QuizMasterResult } from "@scholarkit/contracts";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AnswerInput,
  answerOf,
  emptyDraft,
  Hint,
  Marks,
  QuestionKind,
  QuestionPrompt,
  Quote,
  type Draft,
} from "../src";
import "./demo.css";
import { SAMPLES } from "./samples";

const params = new URLSearchParams(location.search);
if (params.has("dark")) document.documentElement.classList.add("dark");

function Sample({ index }: { index: number }) {
  const { question, result, topic } = SAMPLES[index]!;
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(question));
  const [hint, setHint] = useState(params.has("hint"));
  const [marked, setMarked] = useState<QuizMasterResult | null>(
    params.has("marked") ? { ...result, id: question.id } : null,
  );
  const answer = answerOf(draft);
  // The answers as they would be sent, for a look in the console: `demoAnswers`.
  useEffect(() => {
    const shown = window as unknown as { demoAnswers?: Record<string, unknown> };
    shown.demoAnswers = { ...shown.demoAnswers, [question.id]: answer };
  }, [answer, question.id]);
  return (
    <section className="demo-card">
      <QuestionKind question={question} about={topic} />
      <QuestionPrompt question={question} />
      {hint && question.hint && <Hint hint={question.hint} />}
      <AnswerInput
        question={question}
        draft={draft}
        onChange={setDraft}
        disabled={marked !== null}
        result={marked ?? undefined}
      />
      {marked && <Marks question={question} result={marked} />}
      {marked?.from && (
        <Quote
          quote={marked.from.quote}
          source="Field (2018), chapter 8"
          page={marked.from.page}
          app="binder"
          onOpen={() => {}}
        />
      )}
      <div className="demo-foot">
        <span className="sk-quiz-grow">
          {question.kind === "sketch" &&
            "Your sketch goes to our model to be marked, and isn't kept."}
        </span>
        {question.hint && !hint && !marked && (
          <button type="button" className="demo-button" onClick={() => setHint(true)}>
            Hint
          </button>
        )}
        {marked ? (
          <button type="button" className="demo-button" onClick={() => setMarked(null)}>
            Try again
          </button>
        ) : (
          <button
            type="button"
            className="demo-button"
            data-primary
            disabled={!answer}
            onClick={() => setMarked({ ...result, id: question.id })}
          >
            Check
          </button>
        )}
      </div>
    </section>
  );
}

function Demo() {
  const only = params.get("q");
  const shown = SAMPLES.flatMap((one, n) =>
    !only || one.question.kind === only ? [n] : [],
  );
  return (
    <main className="demo">
      <div className="demo-head">
        <h1>Quiz me's question tools</h1>
        <button
          type="button"
          className="demo-button"
          onClick={() => document.documentElement.classList.toggle("dark")}
        >
          Light or dark
        </button>
      </div>
      {shown.map((n) => (
        <Sample key={n} index={n} />
      ))}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
