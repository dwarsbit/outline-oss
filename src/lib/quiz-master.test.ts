import { describe, expect, it } from "vitest";
import type {
  QuizMasterQuestion,
  QuizMasterResult,
  QuizVerdict,
} from "@scholarkit/contracts";
import {
  answerableKinds,
  clock,
  examFor,
  examMaterial,
  examTopics,
  markedWork,
  nextLevel,
  nextQuestion,
  quizMasterChecks,
  scoreOf,
  startLevel,
  verdictOf,
  type Asked,
} from "./quiz-master";
import { newCourse, type Check, type Course, type Deadline, type Topic } from "./year";

const topic = (title: string, more: Partial<Topic> = {}): Topic => ({
  id: title,
  title,
  lecture: "",
  for: "",
  covers: "",
  notes: "",
  checks: [],
  otherLines: [],
  otherCheckLines: [],
  ...more,
});

const deadline = (
  title: string,
  due: string,
  more: Partial<Deadline> = {},
): Deadline => ({
  id: title,
  title,
  kind: "exam",
  due,
  time: null,
  weight: "",
  status: "not-started",
  length: "",
  handIn: "",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
  ...more,
});

const rated = (rating: Check["rating"]): Check[] => [
  { on: "2027-03-01", source: "Self", score: null, rating, note: "" },
];

const question = (
  id: string,
  level: number,
  kind: "choice" | "short" = "choice",
  part = 0,
): QuizMasterQuestion =>
  kind === "choice"
    ? {
        id,
        level,
        part,
        prompt: `Question ${id}`,
        show: [],
        point: `Point ${id}`,
        hint: null,
        kind,
        choices: ["a", "b"],
        multiple: false,
      }
    : {
        id,
        level,
        part,
        prompt: `Question ${id}`,
        show: [],
        point: `Point ${id}`,
        hint: null,
        kind,
      };

const asked = (
  one: QuizMasterQuestion,
  verdict: QuizVerdict | null,
  second = false,
): Asked => ({
  question: one,
  answer: null,
  second,
  result:
    verdict === null
      ? null
      : ({
          id: one.id,
          verdict,
          points: [],
          note: "",
          why: "",
          key: { kind: "short", text: "" },
          from: null,
        } satisfies QuizMasterResult),
});

const TODAY = "2027-03-16";

function course(topics: Topic[], deadlines: Deadline[] = []): Course {
  return {
    ...newCourse("courses/Stats.md", "Statistics with R", "blue", null),
    topics,
    deadlines,
  };
}

describe("the quiz master", () => {
  it("starts harder on a topic that has gone well", () => {
    expect(startLevel(topic("New"))).toBe(1);
    expect(startLevel(topic("Shaky", { checks: rated("shaky") }))).toBe(1);
    expect(startLevel(topic("Sure", { checks: rated("fairly-sure") }))).toBe(2);
  });

  it("goes up a level after a right answer and down after a wrong one", () => {
    expect([nextLevel(1, "right"), nextLevel(3, "right")]).toEqual([2, 3]);
    expect([
      nextLevel(2, "partly"),
      nextLevel(2, "wrong"),
      nextLevel(1, "wrong"),
    ]).toEqual([2, 1, 1]);
  });

  it("picks a question not asked yet, at the level or the nearest below, of another kind", () => {
    const questions = [
      question("q1", 1),
      question("q2", 1, "short"),
      question("q3", 2),
      question("q4", 3),
    ];
    expect(nextQuestion(questions, [], 1)?.id).toBe("q1");
    // After a choice question, the short answer at the same level.
    expect(nextQuestion(questions, ["q1"], 1)?.id).toBe("q2");
    expect(nextQuestion(questions, ["q1"], 2)?.id).toBe("q3");
    // Level 2 is used up: level 1 before level 3, and a short answer after a choice.
    expect(nextQuestion(questions, ["q3"], 2)?.id).toBe("q2");
    expect(nextQuestion(questions, ["q1", "q2", "q3"], 1)?.id).toBe("q4");
    expect(nextQuestion(questions, ["q1", "q2", "q3", "q4"], 1)).toBe(null);
  });

  it("counts right on the second try as partly, and an unanswered question as wrong", () => {
    const one = question("q1", 1);
    expect(verdictOf(asked(one, "right"))).toBe("right");
    expect(verdictOf(asked(one, "right", true))).toBe("partly");
    expect(verdictOf(asked(one, "wrong", true))).toBe("wrong");
    expect(verdictOf(asked(one, null))).toBe("wrong");
    expect(
      scoreOf([asked(one, "right"), asked(one, "partly"), asked(one, null)]),
    ).toEqual({ right: 1, partly: 1, total: 3 });
  });

  it("saves a check of each topic it asked about, with what was missed", () => {
    const topics = [topic("Assumptions"), topic("t-tests"), topic("Power")];
    const checks = quizMasterChecks(
      [
        asked(question("q1", 1, "choice", 0), "right"),
        asked(question("q2", 1, "choice", 0), "partly"),
        asked(question("q3", 1, "choice", 1), "wrong"),
        asked(question("q4", 1, "choice", 1), "right"),
      ],
      topics,
      TODAY,
    );
    expect(checks).toEqual([
      {
        topic: "Assumptions",
        check: {
          on: TODAY,
          source: "Quiz me",
          score: { done: 1, total: 2 },
          rating: null,
          note: "Missed: Point q2",
        },
      },
      {
        topic: "t-tests",
        check: {
          on: TODAY,
          source: "Quiz me",
          score: { done: 1, total: 2 },
          rating: null,
          note: "Missed: Point q3",
        },
      },
    ]);
  });

  it("finds the exam a topic is for, and the topics an exam rehearsal mixes", () => {
    const midterm = deadline("Midterm", "2027-03-25");
    const final = deadline("Final", "2027-06-20");
    const regression = topic("Regression", { for: "Midterm" });
    const anova = topic("ANOVA", { for: "Final" });
    const power = topic("Power", { for: "Midterm", checks: rated("solid") });
    const tests = topic("t-tests", { for: "Midterm", checks: rated("shaky") });
    const all = topic("Reporting");
    const stats = course([regression, anova, power, tests, all], [midterm, final]);
    expect(examFor(stats, regression, TODAY)?.title).toBe("Midterm");
    expect(examFor(stats, anova, TODAY)?.title).toBe("Final");
    // A topic for no exam in particular: the next exam.
    expect(examFor(stats, all, TODAY)?.title).toBe("Midterm");
    expect(examFor(stats, topic("Gone", { for: "Resit" }), TODAY)).toBe(null);
    expect(examFor(course([all]), all, TODAY)).toBe(null);
    // This topic first, then the weakest, not checked first; Reporting is for every exam.
    expect(examTopics(stats, midterm, power).map((one) => one.title)).toEqual([
      "Power",
      "Regression",
      "Reporting",
      "t-tests",
    ]);
    const { parts, sources } = examMaterial(stats, [power, tests]);
    expect(parts.map((one) => one.topic.title)).toEqual(["Power", "t-tests"]);
    expect(sources).toEqual([[], []]);
  });

  it("names the course's marked work, once each", () => {
    const stats = {
      ...course(
        [],
        [
          deadline("Midterm", "2027-03-25"),
          deadline("Essay", "2027-04-01", { kind: "hand-in" }),
        ],
      ),
    };
    stats.items = [
      {
        ...stats.items[0],
        id: "PS",
        title: "Problem set 4",
        kind: "exercise",
        on: TODAY,
        time: null,
        progress: null,
        takes: null,
        where: "",
        recording: "",
        for: "",
        done: null,
        notes: "",
        otherLines: [],
      },
      {
        id: "R",
        title: "Field (2018)",
        kind: "reading",
        on: TODAY,
        time: null,
        progress: null,
        takes: null,
        where: "",
        recording: "",
        for: "",
        done: null,
        notes: "",
        otherLines: [],
      },
      {
        id: "M",
        title: "Midterm",
        kind: "exercise",
        on: TODAY,
        time: null,
        progress: null,
        takes: null,
        where: "",
        recording: "",
        for: "",
        done: null,
        notes: "",
        otherLines: [],
      },
    ];
    expect(markedWork(stats)).toEqual(["Midterm", "Essay", "Problem set 4"]);
  });

  it("leaves sketches out without a pen or mouse", () => {
    expect(answerableKinds(true)).toContain("sketch");
    expect(answerableKinds(false)).not.toContain("sketch");
    expect(answerableKinds(false)).toHaveLength(7);
  });

  it("shows the time left as minutes and seconds", () => {
    expect([clock(30 * 60), clock(65.2), clock(0), clock(-3)]).toEqual([
      "30:00",
      "1:06",
      "0:00",
      "0:00",
    ]);
  });
});
