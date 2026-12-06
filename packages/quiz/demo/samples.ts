// A quiz of every kind, as the quiz master's API sends it, with the marks it would give.

import type {
  QuizMasterQuestion,
  QuizMasterResult,
  QuizShow,
} from "@scholarkit/contracts";

const base = { level: 1, part: 0, show: [] as QuizShow[], hint: null as string | null };

export const SAMPLES: Array<{
  question: QuizMasterQuestion;
  result: Omit<QuizMasterResult, "id">;
  topic: string;
}> = [
  {
    topic: "Regression assumptions",
    question: {
      ...base,
      id: "q1",
      kind: "choice",
      prompt:
        "A funnel shape in the residuals against the fitted values points to which problem?",
      point: "Equal variance",
      hint: "Look at how the spread changes as the fitted values grow.",
      choices: [
        "Unequal variance of the residuals",
        "Residuals that aren't normal",
        "Errors that aren't independent",
        "A relation that isn't linear",
      ],
      multiple: false,
    },
    result: {
      verdict: "right",
      points: [{ point: "Equal variance", met: true }],
      note: "",
      why: "A funnel means the spread of the residuals grows with the fitted values: heteroscedasticity.",
      key: { kind: "choice", picked: [0] },
      from: {
        part: 0,
        source: 1,
        page: 312,
        quote:
          "If the spread of the residuals gets wider as the predicted values get bigger, the variance is not equal",
      },
    },
  },
  {
    topic: "Kinematics",
    question: {
      ...base,
      id: "q2",
      kind: "number",
      prompt:
        "A stone falls from rest for 2 s. How fast is it going then? Take $g = 9.81$ m/s².",
      point: "Speed under constant acceleration",
      hint: "Speed is acceleration times time when you start from rest.",
      unit: "m/s",
    },
    result: {
      verdict: "wrong",
      points: [{ point: "Speed under constant acceleration", met: false }],
      note: "",
      why: "From rest, $v = g t = 9.81 \\times 2$.",
      key: { kind: "number", value: 19.62, unit: "m/s", tolerance: 0.05 },
      from: null,
    },
  },
  {
    topic: "Linear models",
    question: {
      ...base,
      id: "q3",
      kind: "equation",
      level: 2,
      prompt:
        "Write the model for the score $y$ with hours $x$ as the predictor, an intercept $b_0$ and slope $b_1$.",
      point: "The linear model",
      hint: "One predictor: an intercept, a slope and an error.",
      show: [{ kind: "equation", latex: "\\hat{y} = b_0 + b_1 x" }],
    },
    result: {
      verdict: "right",
      points: [{ point: "The linear model", met: true }],
      note: "",
      why: "Each score is the line's prediction plus an error.",
      key: { kind: "equation", latex: "y=b_0+b_1x+\\varepsilon" },
      from: null,
    },
  },
  {
    topic: "Regression assumptions",
    question: {
      ...base,
      id: "q4",
      kind: "sketch",
      level: 2,
      prompt:
        "Sketch the residuals against the fitted values you'd expect when the variance of the residuals isn't equal.",
      point: "Equal variance",
      canvas: { kind: "axes", x: "Fitted values", y: "Residuals" },
    },
    result: {
      verdict: "right",
      points: [
        { point: "Points centred on zero", met: true },
        { point: "Spread grows with the fitted values", met: true },
      ],
      note: "Your points spread further from zero as the fitted values grow: the fan shape of unequal variance.",
      why: "",
      key: {
        kind: "sketch",
        text: "A fan: points around zero, spreading out to the right.",
      },
      from: null,
    },
  },
  {
    topic: "t-tests",
    question: {
      ...base,
      id: "q5",
      kind: "label",
      level: 3,
      prompt:
        "Finish the diagram: which test do you use to compare the means of two groups? Drag a test into each gap.",
      point: "Choosing a t-test",
      mermaid:
        "flowchart LR\n  A[Two groups] --> B{The same people twice?}\n  B -- Yes --> C[GAP1]\n  B -- No --> D{Equal variances?}\n  D -- Yes --> E[GAP2]\n  D -- No --> F[GAP3]",
      gaps: 3,
      labels: ["Welch's t-test", "Paired t-test", "Mann–Whitney U", "Student's t-test"],
    },
    result: {
      verdict: "partly",
      points: [{ point: "Choosing a t-test", met: false }],
      note: "",
      why: "Paired data take the paired test; unequal variances take Welch's.",
      key: { kind: "label", placed: [1, 3, 0] },
      from: null,
    },
  },
  {
    topic: "Regression assumptions",
    question: {
      ...base,
      id: "q6",
      kind: "order",
      prompt: "Put the steps of checking a linear model in order.",
      point: "Order of checks",
      items: [
        "Plot the residuals against the fitted values",
        "Fit the model",
        "Report the model",
        "Look for outliers and influential cases",
      ],
    },
    result: {
      verdict: "partly",
      points: [{ point: "Order of checks", met: false }],
      note: "",
      why: "Fit, then look at outliers, then the residuals, then report.",
      key: { kind: "order", order: [1, 3, 0, 2] },
      from: null,
    },
  },
  {
    topic: "Research designs",
    question: {
      ...base,
      id: "q7",
      kind: "match",
      prompt: "Match each design to the threat it is most open to.",
      point: "Threats to validity",
      left: [
        "Pretest and posttest, one group",
        "Two groups, not random",
        "Survey at one moment",
      ],
      right: ["Selection", "Maturation", "Reverse causation"],
    },
    result: {
      verdict: "right",
      points: [{ point: "Threats to validity", met: true }],
      note: "",
      why: "",
      key: { kind: "match", matched: [1, 0, 2] },
      from: null,
    },
  },
  {
    topic: "Economics: supply and demand",
    question: {
      ...base,
      id: "q8",
      kind: "short",
      level: 3,
      prompt:
        "The graph shows demand before and after a change. What happened, and what does it do to the price?",
      point: "Shifts of demand",
      show: [
        {
          kind: "graph",
          graph: {
            x: { min: 0, max: 10, label: "Quantity" },
            y: { min: 0, max: 10, label: "Price" },
            curves: [
              { latex: "y=8-0.7x", label: "D₁" },
              { latex: "y=10-0.7x", label: "D₂" },
              { latex: "y=1+0.6x", label: "S" },
            ],
            points: [],
          },
        },
      ],
    },
    result: {
      verdict: "partly",
      points: [
        { point: "Demand shifted to the right", met: true },
        { point: "The price goes up", met: false },
      ],
      note: "Right that demand grew. Where the new demand line meets supply, the price is higher too.",
      why: "",
      key: {
        kind: "short",
        text: "Demand rose (shifted right), so the price and the quantity both go up.",
      },
      from: {
        part: 0,
        source: 0,
        page: null,
        quote: "A rise in demand moves the curve to the right and raises the price",
      },
    },
  },
  {
    topic: "Homeostasis",
    question: {
      ...base,
      id: "q9",
      kind: "sketch",
      level: 2,
      prompt:
        "Draw the arrow that makes this a negative feedback loop, and write a minus sign on it.",
      point: "Negative feedback",
      canvas: {
        kind: "diagram",
        mermaid:
          "flowchart LR\n  A[Blood sugar rises] --> B[Pancreas releases insulin]\n  B --> C[Cells take up sugar]\n  C --> D[Blood sugar falls]",
      },
    },
    result: {
      verdict: "right",
      points: [
        { point: "Arrow from the effect back to the start", met: true },
        { point: "Marked as lowering it", met: true },
      ],
      note: "Your arrow runs from the fall in blood sugar back to the rise, marked minus.",
      why: "",
      key: { kind: "sketch", text: "An arrow from D back to A, marked minus." },
      from: null,
    },
  },
];
