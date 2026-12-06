import { describe, expect, it } from "vitest";
import { answerOf, emptyDraft, parseNumber } from "./answers";
import { curvePath, curvesOf, rightSide, tickLabel, ticks } from "./graph";
import { empty, place } from "./questions/Placer";
import { hitStroke, penPath, type Stroke } from "./sketch";
import { splitMath } from "./Tex";

const base = {
  id: "q1",
  level: 1,
  part: 0,
  prompt: "?",
  show: [],
  point: "",
  hint: null,
};

describe("answers", () => {
  it("reads numbers as people type them", () => {
    expect(parseNumber("9.81")).toBe(9.81);
    expect(parseNumber("9,81")).toBe(9.81);
    expect(parseNumber(" -0,5 ")).toBe(-0.5);
    expect(parseNumber("−3")).toBe(-3);
    expect(parseNumber("1,234,567.5")).toBe(1234567.5);
    expect(parseNumber("1.234.567,5")).toBe(1234567.5);
    expect(parseNumber("12 500")).toBe(12500);
    expect(parseNumber("1.5e6")).toBe(1.5e6);
    expect(parseNumber("1.5 × 10^6")).toBe(1.5e6);
    expect(parseNumber("6.02x10^-23")).toBe(6.02e-23);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("about 9")).toBeNull();
    expect(parseNumber("9.8.1")).toBeNull();
  });

  it("sends an answer only once there is one", () => {
    const choice = {
      ...base,
      kind: "choice" as const,
      choices: ["a", "b"],
      multiple: false,
    };
    expect(answerOf(emptyDraft(choice))).toBeNull();
    expect(answerOf({ kind: "choice", picked: [1] })).toEqual({
      kind: "choice",
      picked: [1],
    });
    expect(answerOf({ kind: "number", text: "9,8" })).toEqual({
      kind: "number",
      value: 9.8,
    });
    expect(answerOf({ kind: "number", text: "nine" })).toBeNull();
    expect(answerOf({ kind: "short", text: "  Because.  " })).toEqual({
      kind: "short",
      text: "Because.",
    });
    expect(answerOf({ kind: "short", text: "  " })).toBeNull();
    // A sketch waits for its picture.
    const dot: Stroke = { tool: "dot", at: [1, 1] };
    expect(answerOf({ kind: "sketch", strokes: [dot], png: "" })).toBeNull();
    expect(
      answerOf({ kind: "sketch", strokes: [dot], png: "data:image/png;base64,AA==" }),
    ).toEqual({ kind: "sketch", png: "data:image/png;base64,AA==" });
    const order = { ...base, kind: "order" as const, items: ["a", "b", "c"] };
    expect(answerOf(emptyDraft(order))).toEqual({ kind: "order", order: [0, 1, 2] });
    const label = {
      ...base,
      kind: "label" as const,
      mermaid: "flowchart LR\n A[GAP1] --> B[GAP2]",
      gaps: 2,
      labels: ["x", "y"],
    };
    expect(emptyDraft(label)).toEqual({ kind: "label", placed: [null, null] });
    expect(answerOf({ kind: "label", placed: [null, 1] })).toEqual({
      kind: "label",
      placed: [null, 1],
    });
  });

  it("puts each card in one place", () => {
    expect(place([null, null, null], 2, 0)).toEqual([2, null, null]);
    // Moving a card takes it out of its old place.
    expect(place([2, null, null], 2, 1)).toEqual([null, 2, null]);
    // A card dropped on a full place takes it.
    expect(place([2, 0, null], 1, 1)).toEqual([2, 1, null]);
    expect(empty([2, 1, null], 0)).toEqual([null, 1, null]);
  });
});

describe("maths in text", () => {
  it("finds inline maths, not prices", () => {
    expect(splitMath("Take $g = 9.81$ m/s².")).toEqual([
      { math: false, text: "Take " },
      { math: true, text: "g = 9.81" },
      { math: false, text: " m/s²." },
    ]);
    expect(splitMath("It costs $5 and $10 now.")).toEqual([
      { math: false, text: "It costs $5 and $10 now." },
    ]);
    expect(splitMath("\\(x^2\\) grows")).toEqual([
      { math: true, text: "x^2" },
      { math: false, text: " grows" },
    ]);
  });
});

describe("graphs", () => {
  const graph = {
    x: { min: -2, max: 2, label: "" },
    y: { min: -5, max: 5, label: "" },
  };

  it("reads curves with Compute Engine, never as code", async () => {
    expect(rightSide("y = 2x+1")).toBe("2x+1");
    expect(rightSide("f(x)=x^2")).toBe("x^2");
    const [line, square, other, broken, script] = await curvesOf([
      "y=2x+1",
      "\\frac{1}{x}",
      "a x",
      "\\frac{",
      "alert(1)",
    ]);
    expect(line!(3)).toBe(7);
    expect(square!(2)).toBe(0.5);
    expect(other).toBeNull();
    expect(broken).toBeNull();
    expect(script).toBeNull();
  });

  it("breaks a curve where it jumps or leaves the plot", async () => {
    const [inverse] = await curvesOf(["\\frac{1}{x}"]);
    const d = curvePath(inverse!, graph);
    expect(d.match(/M/g)!.length).toBeGreaterThanOrEqual(2);
    expect(d).not.toContain("NaN");
  });

  it("puts round numbers on the axes", () => {
    expect(ticks(0, 10)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1]);
    expect(ticks(0, 0)).toEqual([]);
    expect(tickLabel(0.30000000000000004)).toBe("0.3");
    expect(tickLabel(2_000_000)).toBe("2.0e6");
  });
});

describe("the sketch", () => {
  const strokes: Stroke[] = [
    { tool: "line", from: [0, 0], to: [100, 0] },
    { tool: "dot", at: [50, 50] },
    { tool: "text", at: [200, 100], text: "peak" },
    {
      tool: "pen",
      points: [
        [300, 300, 0.5],
        [320, 310, 0.5],
      ],
    },
  ];

  it("erases what the eraser touches, the newest first", () => {
    expect(hitStroke(strokes, [50, 4])).toBe(0);
    expect(hitStroke(strokes, [52, 52])).toBe(1);
    expect(hitStroke(strokes, [210, 96])).toBe(2);
    expect(hitStroke(strokes, [310, 305])).toBe(3);
    expect(hitStroke(strokes, [400, 50])).toBe(-1);
  });

  it("draws a pen stroke as a filled outline", () => {
    expect(
      penPath([
        [0, 0, 0.5],
        [10, 10, 0.5],
        [20, 5, 0.5],
      ]),
    ).toMatch(/^M.*Z$/);
  });
});
