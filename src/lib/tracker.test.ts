import { describe, expect, it } from "vitest";
import {
  itemsOf,
  minutesLeft,
  roomiestDay,
  slipped,
  summarize,
  toggleDone,
} from "./tracker";
import { newCourse, type TrackerItem } from "./year";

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

const course = (items: TrackerItem[]) => ({
  ...newCourse("Y/A.md", "A", "blue"),
  items,
});

// Tuesday 16 March 2027.
const TODAY = "2027-03-16";

describe("the tracker", () => {
  it("lists items by day, timed ones first", () => {
    const all = itemsOf([
      course([
        item("Read", "2027-03-16"),
        item("Lecture", "2027-03-16", { kind: "lecture", time: "09:00" }),
        item("Earlier", "2027-03-15"),
      ]),
    ]);
    expect(all.map((entry) => entry.item.title)).toEqual([
      "Earlier",
      "Lecture",
      "Read",
    ]);
  });

  it("finds what slipped: not done, day passed, lectures only with a recording", () => {
    const all = itemsOf([
      course([
        item("Open reading", "2027-03-10"),
        item("Done reading", "2027-03-10", { done: "2027-03-10" }),
        item("Lecture", "2027-03-09", { kind: "lecture" }),
        item("Recorded lecture", "2027-03-09", { kind: "lecture", recording: "yes" }),
        item("Today", TODAY),
        item("Last year", "2026-06-01"),
      ]),
    ]);
    expect(slipped(all, TODAY, "2026-09-01").map((entry) => entry.item.title)).toEqual([
      "Recorded lecture",
      "Open reading",
    ]);
  });

  it("moves what slipped to the weekday with the most room", () => {
    const all = itemsOf([
      course([
        item("a", TODAY),
        item("b", "2027-03-17"),
        item("c", "2027-03-18", { done: TODAY }),
        item("d", "2027-03-19"),
        item("e", "2027-03-22"),
      ]),
    ]);
    // Thursday 18 has only a done item; the weekend doesn't count.
    expect(roomiestDay(all, TODAY)).toBe("2027-03-18");
    // From a Saturday, Monday is the first weekday.
    expect(roomiestDay([], "2027-03-20")).toBe("2027-03-22");
  });

  it("adds up the time left and sums each kind", () => {
    const all = itemsOf([
      course([
        item("Read", TODAY, { takes: 40, progress: { done: 12, total: 24 } }),
        item("Read more", TODAY, {
          takes: 50,
          progress: { done: 3, total: 23 },
          done: TODAY,
        }),
        item("Set", TODAY, { kind: "exercise", progress: { done: 3, total: 6 } }),
        item("Watch", "2027-03-15", { kind: "lecture", recording: "yes", takes: 95 }),
      ]),
    ]);
    expect(minutesLeft(all)).toBe(135);
    expect(minutesLeft([])).toBeNull();
    const summary = summarize(all, TODAY);
    expect(summary.reading).toEqual({
      done: 1,
      total: 2,
      units: { done: 35, total: 47 },
      toWatch: 0,
    });
    expect(summary.exercise.units).toEqual({ done: 3, total: 6 });
    expect(summary.lecture).toMatchObject({
      done: 0,
      total: 1,
      units: null,
      toWatch: 1,
    });
  });

  it("marks an item done today, with all its pages", () => {
    const done = toggleDone(
      item("Read", TODAY, { progress: { done: 3, total: 9 } }),
      TODAY,
    );
    expect(done).toMatchObject({ done: TODAY, progress: { done: 9, total: 9 } });
    expect(toggleDone(done, TODAY).done).toBeNull();
  });
});
