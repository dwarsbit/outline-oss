// @vitest-environment happy-dom
import type { QuizMasterQuestion, QuizMasterResult } from "@scholarkit/contracts";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { emptyDraft, type Draft } from "./answers";
import { Marks } from "./Marks";
import { AnswerInput } from "./Question";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

const render = (node: React.ReactNode) => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
};

const choice: QuizMasterQuestion = {
  id: "q1",
  kind: "choice",
  level: 1,
  part: 0,
  prompt: "Which?",
  show: [],
  point: "P",
  hint: null,
  choices: ["One", "Two", "Three"],
  multiple: true,
};

function Harness({ question, seen }: { question: QuizMasterQuestion; seen: Draft[] }) {
  const [draft, setDraft] = useState(() => emptyDraft(question));
  return (
    <AnswerInput
      question={question}
      draft={draft}
      onChange={(next) => {
        seen.push(next);
        setDraft(next);
      }}
    />
  );
}

describe("answering", () => {
  it("picks several choices when more than one is right", () => {
    const seen: Draft[] = [];
    const page = render(<Harness question={choice} seen={seen} />);
    const boxes = [...page.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')];
    expect(boxes).toHaveLength(3);
    act(() => boxes[2]!.click());
    act(() => boxes[0]!.click());
    act(() => boxes[2]!.click());
    expect(seen.at(-1)).toEqual({ kind: "choice", picked: [0] });
    expect(boxes[0]!.getAttribute("aria-checked")).toBe("true");
  });

  it("picks one choice otherwise", () => {
    const seen: Draft[] = [];
    const page = render(
      <Harness question={{ ...choice, multiple: false }} seen={seen} />,
    );
    const radios = [...page.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    act(() => radios[0]!.click());
    act(() => radios[1]!.click());
    expect(seen.at(-1)).toEqual({ kind: "choice", picked: [1] });
  });

  it("shows the marks point by point, and the right order", () => {
    const order: QuizMasterQuestion = {
      ...choice,
      kind: "order",
      items: ["Report", "Fit", "Check"],
    } as QuizMasterQuestion;
    const result: QuizMasterResult = {
      id: "q1",
      verdict: "partly",
      points: [
        { point: "Fit first", met: true },
        { point: "Report last", met: false },
      ],
      note: "Close.",
      why: "Fit, check, report.",
      key: { kind: "order", order: [1, 2, 0] },
      from: null,
    };
    const page = render(<Marks question={order} result={result} />);
    expect(page.querySelector("[data-verdict]")!.getAttribute("data-verdict")).toBe(
      "partly",
    );
    expect(
      [...page.querySelectorAll(".sk-quiz-points li")].map((li) =>
        li.getAttribute("data-met"),
      ),
    ).toEqual(["true", "false"]);
    expect([...page.querySelectorAll("ol li")].map((li) => li.textContent)).toEqual([
      "Fit",
      "Check",
      "Report",
    ]);
    expect(page.textContent).toContain("Fit, check, report.");
  });

  it("keeps the right answer back while a second try is open", () => {
    const result: QuizMasterResult = {
      id: "q1",
      verdict: "wrong",
      points: [{ point: "P", met: false }],
      note: "",
      why: "Because two.",
      key: { kind: "number", value: 2, unit: "m", tolerance: 0 },
      from: null,
    };
    const page = render(
      <Marks
        question={{ ...choice, kind: "number", unit: "m" } as QuizMasterQuestion}
        result={result}
        showAnswer={false}
      />,
    );
    expect(page.textContent).not.toContain("Because two.");
    expect(page.textContent).not.toContain("The answer");
  });
});
