import { describe, expect, it } from "vitest";
import {
  confidenceOf,
  gapSteps,
  lectureRange,
  nextExam,
  ratingOf,
  roomyDays,
  standing,
  topicsFor,
  weakSpots,
} from "./audit";
import { ServerError } from "@scholarkit/editor/lib/account";
import {
  quizCandidates,
  quizCheck,
  quizNeedsPlan,
  quizProblem,
  quizTopic,
  shuffled,
  sourceLine,
} from "./quiz";
import { itemsOf } from "./tracker";
import {
  newCourse,
  type Check,
  type Deadline,
  type Topic,
  type TrackerItem,
} from "./year";

const check = (on: string, result: string, source = "Problem set"): Check => {
  const [done, total] = result.split(" of ").map(Number);
  return result.includes(" of ")
    ? { on, source, score: { done, total }, rating: null, note: "" }
    : { on, source: "Self", score: null, rating: result as Check["rating"], note: "" };
};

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

const exam = (title: string, due: string, more: Partial<Deadline> = {}): Deadline => ({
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

const item = (
  title: string,
  on: string,
  more: Partial<TrackerItem> = {},
): TrackerItem => ({
  id: title,
  title,
  kind: "reading",
  on,
  time: null,
  progress: null,
  takes: null,
  where: "",
  recording: "",
  for: "",
  done: null,
  notes: "",
  otherLines: [],
  ...more,
});

// Tuesday 16 March 2027.
const TODAY = "2027-03-16";

describe("the audit", () => {
  it("rates a value: 85% solid, 70% fairly sure, 50% getting there", () => {
    expect(
      ["0.9", "0.85", "0.7", "0.6", "0.5", "0.4"].map(Number).map(ratingOf),
    ).toEqual([
      "solid",
      "solid",
      "fairly-sure",
      "getting-there",
      "getting-there",
      "shaky",
    ]);
  });

  it("weighs the last three checks, the newest most, and sees the trend", () => {
    expect(confidenceOf(topic("New"))).toEqual({
      rating: null,
      value: 0,
      trend: null,
      last: null,
    });
    // (2/5 × 3 + 0.55 × 2 + 5/5 × 1) / 6 = 0.55; the oldest check no longer counts.
    const shaky = confidenceOf(
      topic("A", {
        checks: [
          check("2027-02-01", "0 of 5"),
          check("2027-03-01", "5 of 5"),
          check("2027-03-12", "2 of 5"),
          check("2027-03-09", "getting-there"),
        ],
      }),
    );
    expect(shaky.value).toBeCloseTo(0.55);
    expect(shaky).toMatchObject({ rating: "getting-there", trend: "down" });
    expect(shaky.last?.on).toBe("2027-03-12");
    const solid = confidenceOf(topic("B", { checks: [check("2027-03-12", "solid")] }));
    expect(solid).toMatchObject({ rating: "solid", trend: null });
  });

  it("finds the next exam and what it covers", () => {
    const course = {
      ...newCourse("Y/A.md", "A", "blue"),
      deadlines: [
        exam("Final exam", "2027-06-10"),
        exam("Midterm exam", "2027-03-29"),
        exam("Old quiz", "2027-03-01"),
        exam("Done quiz", "2027-03-20", { status: "handed-in" }),
      ],
      topics: [
        topic("One", { lecture: "1", for: "midterm exam" }),
        topic("Six", { lecture: "Lecture 6" }),
        topic("Seven", { lecture: "7", for: "Final exam" }),
      ],
    };
    const next = nextExam(course, TODAY);
    expect(next?.title).toBe("Midterm exam");
    const { covered, other } = topicsFor(course, next);
    expect(covered.map((one) => one.title)).toEqual(["One", "Six"]);
    expect(other.map((one) => one.title)).toEqual(["Seven"]);
    expect(lectureRange(covered)).toEqual({ from: 1, to: 6 });
    expect(standing(covered)).toMatchObject({ unchecked: 2 });
  });

  it("lists the weak spots before exams of the next four weeks, weakest first", () => {
    const course = {
      ...newCourse("Y/A.md", "A", "blue"),
      deadlines: [exam("Midterm exam", "2027-03-29")],
      topics: [
        topic("Unchecked"),
        topic("Solid", { checks: [check("2027-03-10", "solid")] }),
        topic("Getting there", { checks: [check("2027-03-10", "3 of 5")] }),
        topic("Shaky", { checks: [check("2027-03-10", "1 of 5")] }),
      ],
    };
    const later = {
      ...newCourse("Y/B.md", "B", "pink"),
      deadlines: [exam("Exam", "2027-05-01")],
      topics: [topic("Far away")],
    };
    expect(weakSpots([course, later], TODAY).map((spot) => spot.topic.title)).toEqual([
      "Shaky",
      "Getting there",
      "Unchecked",
    ]);
  });

  it("closes the gap: the week's readings, scores below full, the recording", () => {
    const course = {
      ...newCourse("Y/A.md", "A", "blue"),
      items: [
        item("Lecture 5: Regression", "2027-03-08", {
          kind: "lecture",
          recording: "https://example.com/5",
          takes: 95,
        }),
        item("Field, chapter 8.3", "2027-03-10", { takes: 40 }),
        item("Field, chapter 9", "2027-03-15"),
        item("Lecture 15", "2027-03-09", { kind: "lecture" }),
      ],
    };
    const steps = gapSteps(
      course,
      topic("Regression", {
        lecture: "5",
        checks: [
          check("2027-03-01", "1 of 5", "Problem set 3"),
          check("2027-03-12", "2 of 5", "Problem set 3"),
          check("2027-03-12", "5 of 5", "Problem set 4"),
          check("2027-03-13", "2 of 5", "Quiz me"),
        ],
      }),
    );
    expect(steps.map((step) => [step.kind, step.source])).toEqual([
      ["reading", "Field, chapter 8.3"],
      ["exercise", "Problem set 3"],
      ["lecture", "Lecture 5: Regression"],
    ]);
    expect(steps[1].check?.on).toBe("2027-03-12");
  });

  it("spreads new work over the weekdays with the most room before a day", () => {
    const all = itemsOf([
      {
        ...newCourse("Y/A.md", "A", "blue"),
        items: [item("a", TODAY), item("b", "2027-03-17"), item("c", "2027-03-19")],
      },
    ]);
    expect(roomyDays(all, TODAY, "2027-03-20", 3)).toEqual([
      "2027-03-18",
      TODAY,
      "2027-03-17",
    ]);
    expect(roomyDays([], "2027-03-20", "2027-03-21", 1)).toEqual(["2027-03-20"]);
  });
});

describe("Quiz me", () => {
  const course = {
    ...newCourse("Y/Stats.md", "Statistics", "blue"),
    notes: "notes-project",
    items: [
      item("Lecture 6: Linear models", "2027-03-09", {
        kind: "lecture",
        page: { id: "p6", path: "Lecture 6.md" },
      }),
      item("Field, chapter 8", "2027-03-10", {
        binder: { binder: "b1", item: "field", path: "field.pdf" },
      }),
      item("Gelman, chapter 3", "2027-03-01", {
        binder: { binder: "b1", item: "gelman", path: "gelman.pdf" },
      }),
      item("Slides", "2027-03-11"),
    ],
    topics: [],
  };
  const regression = topic("Regression assumptions", {
    lecture: "Lecture 6",
    covers: "Linearity, equal variance",
    checks: [
      check("2027-03-01", "2 of 5"),
      { ...check("2027-03-02", "3 of 5"), note: "Mixed up equal variance" },
    ],
  });

  it("offers the lecture's notes and the readings in Binder, those of its week ticked", () => {
    const found = quizCandidates(course, regression);
    expect(found.map((one) => [one.key, one.picked])).toEqual([
      ["notes:p6", true],
      ["reading:b1/field", true],
      ["reading:b1/gelman", false],
    ]);
    expect(found[0].source).toEqual({
      kind: "notes",
      project: "notes-project",
      page: "p6",
      path: "Lecture 6.md",
    });
    // Without notes in Cursive, a topic with no lecture has only readings, none ticked.
    expect(
      quizCandidates({ ...course, notes: null }, topic("Other")).map((one) => [
        one.key,
        one.picked,
      ]),
    ).toEqual([
      ["reading:b1/field", false],
      ["reading:b1/gelman", false],
    ]);
  });

  it("sends the topic with where it went wrong before", () => {
    expect(quizTopic(course, regression)).toEqual({
      course: "Statistics",
      title: "Regression assumptions",
      lecture: "Lecture 6",
      covers: "Linearity, equal variance",
      notes: "",
      missed: ["Problem set: Mixed up equal variance"],
    });
  });

  it("says what a quiz would read of each source", () => {
    const [notes, field] = quizCandidates(course, regression);
    expect(
      sourceLine(
        notes,
        {
          state: "ready",
          title: "Lecture 6",
          words: 410,
          part: "section",
          passages: 0,
          pages: null,
        },
        regression,
      ),
    ).toBe("Cursive · the part under “Regression assumptions” · 410 words");
    expect(
      sourceLine(
        field,
        {
          state: "ready",
          title: "Field",
          words: 2000,
          part: "passages",
          passages: 8,
          pages: { first: 309, last: 318 },
        },
        regression,
      ),
    ).toBe("Binder · 8 passages on this topic, pages 309 to 318");
    expect(
      sourceLine(
        field,
        { state: "no_text", title: "Field", reason: "no text" },
        regression,
      ),
    ).toBe("Binder · no text yet: run Recognize the text in Binder");
  });

  it("says why the server wrote no quiz", () => {
    expect(quizProblem(new ServerError(403, "plus_needed", "x"))).toBe(
      "Quiz me comes with Plus and Pro.",
    );
    expect(quizProblem(new ServerError(401, "unauthorized", "x"))).toBe(
      "Sign in to your Scholarkit account to use Quiz me.",
    );
    expect(quizProblem(new Error("boom"))).toBe("The assistant stopped. Try again.");
    // Free gets the plans instead of Try again.
    expect(quizNeedsPlan(new ServerError(403, "plus_needed", "x"))).toBe(true);
    expect(quizNeedsPlan(new ServerError(429, "rate_limited", "x"))).toBe(false);
  });

  it("keeps the right answer when it shuffles the choices", () => {
    const question = {
      question: "Q",
      choices: ["a", "b", "c", "d"],
      answer: 1,
      point: "",
      why: "",
    };
    const mixed = shuffled(question, () => 0);
    expect(mixed.choices[mixed.answer]).toBe("b");
    expect([...mixed.choices].sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("scores a quiz and notes what was missed", () => {
    const question = (point: string) => ({
      question: point,
      choices: ["a", "b"],
      answer: 0,
      point,
      why: "",
    });
    expect(
      quizCheck(
        [question("One"), question("Two"), question("Three")],
        [0, 1, 1],
        TODAY,
      ),
    ).toEqual({
      on: TODAY,
      source: "Quiz me",
      score: { done: 1, total: 3 },
      rating: null,
      note: "Missed: Two, Three",
    });
  });
});
