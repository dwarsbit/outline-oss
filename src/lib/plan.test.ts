import { describe, expect, it } from "vitest";
import { linkedRefs, refKey } from "./binder-links";
import { canDraft, PlanError, planMessages, readPlan } from "./plan";
import {
  newCourse,
  readBinderRef,
  readCourse,
  writeCourse,
  type Course,
  type Deadline,
  type TrackerItem,
} from "./year";

const deadline = (more: Partial<Deadline> = {}): Deadline => ({
  id: "Literature review",
  title: "Literature review",
  kind: "hand-in",
  due: "2027-03-26",
  time: "17:00",
  weight: "25%",
  status: "not-started",
  length: "2,500 words",
  handIn: "",
  notes: "",
  steps: [],
  otherLines: [],
  otherPlanLines: [],
  ...more,
});

const reading = (more: Partial<TrackerItem> = {}): TrackerItem => ({
  id: "Clark (2013)",
  title: "Clark (2013)",
  kind: "reading",
  on: "2027-03-16",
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

describe("readings in Binder", () => {
  const ref = {
    binder: "aBcDeFgHiJkLmNoPqRsTuV",
    item: "0f8fad5b-d9cb-469f-a165-70867728950e",
    path: "items/Clark 2013 · Whatever next.md",
  };

  it("reads and writes the Binder item of a reading", () => {
    const course: Course = {
      ...newCourse("Year 2/Neuro.md", "Neuro", "violet"),
      items: [reading({ binder: ref })],
    };
    const written = writeCourse(course);
    expect(written).toContain(
      `- Binder: ${ref.binder}/${ref.item} · items/Clark 2013 · Whatever next.md`,
    );
    expect(readCourse(course.path, written).items[0].binder).toEqual(ref);
    expect(readBinderRef("not a link")).toBeNull();
    expect(readBinderRef(`${ref.binder}/${ref.item}`)).toEqual({ ...ref, path: "" });
  });

  it("lists each linked item once", () => {
    const course: Course = {
      ...newCourse("Year 2/Neuro.md", "Neuro", "violet"),
      items: [
        reading({ binder: ref }),
        reading({ title: "Again", binder: ref }),
        reading(),
      ],
    };
    expect(linkedRefs([course]).map(refKey)).toEqual([`${ref.binder}/${ref.item}`]);
  });
});

describe("drafting a plan", () => {
  const course = newCourse("Year 2/Neuro.md", "Cognitive neuroscience", "violet");
  const reply = (steps: unknown) => ({
    role: "assistant" as const,
    content: "",
    tool_calls: [
      {
        id: "1",
        type: "function" as const,
        function: { name: "write_plan", arguments: JSON.stringify({ steps }) },
      },
    ],
  });

  it("asks with the deadline, its days and what else is due before it", () => {
    const other = {
      course,
      deadline: deadline({ title: "Problem set 4", due: "2027-03-18" }),
    };
    const later = {
      course,
      deadline: deadline({ title: "Final exam", due: "2027-06-16" }),
    };
    const [system, user] = planMessages(course, deadline(), "2027-03-01", "nl", [
      other,
      later,
    ]);
    expect(system.content).toContain("Write the steps in Dutch.");
    expect(user.content).toContain("Today: 2027-03-01");
    expect(user.content).toContain("Due: 2027-03-26 17:00");
    expect(user.content).toContain(
      "- 2027-03-18: Problem set 4 (Cognitive neuroscience, 25%)",
    );
    expect(user.content).not.toContain("Final exam");
  });

  it("keeps the steps between today and the due day, in order", () => {
    const steps = readPlan(
      reply([
        { text: "Full draft", by: "2027-03-23" },
        { text: "Pick sources · ten to fifteen", by: "2027-02-20" },
        { text: "Hand in", by: "2027-04-02" },
        { text: "  ", by: "2027-03-10" },
        { text: "Outline the sections", by: "next week" },
      ]),
      "2027-03-01",
      "2027-03-26",
    );
    expect(steps).toEqual([
      { text: "Pick sources - ten to fifteen", by: "2027-03-01", done: false },
      { text: "Full draft", by: "2027-03-23", done: false },
      { text: "Hand in", by: "2027-03-26", done: false },
      { text: "Outline the sections", by: null, done: false },
    ]);
    expect(() =>
      readPlan({ role: "assistant", content: "Sorry" }, "2027-03-01", "2027-03-26"),
    ).toThrow(PlanError);
  });

  it("drafts only for what isn't handed in or past", () => {
    expect(canDraft(deadline(), "2027-03-01")).toBe(true);
    expect(canDraft(deadline({ status: "handed-in" }), "2027-03-01")).toBe(false);
    expect(canDraft(deadline(), "2027-03-26")).toBe(false);
  });
});
