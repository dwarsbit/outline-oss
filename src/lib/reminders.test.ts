import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDERS, remindersOf } from "./reminders";
import { readCourse } from "./year";

const statistics = readCourse(
  "Year 2/Statistics with R.md",
  `---
title: Statistics with R
color: blue
---

## Deadlines

### Problem set 4

- Kind: hand-in
- Due: 2027-03-10 17:00
- Weight: 5%

#### Plan

- [x] Questions 1 to 3 · 2027-03-08
- [ ] Questions 4 to 6 · 2027-03-09

### Report

- Kind: hand-in
- Due: 2027-03-10
- Status: handed in

### Midterm exam

- Kind: exam
- Due: 2027-03-12

## Tracker

### Lecture 7: Mixed models

- Kind: lecture
- On: 2027-03-09 09:00
- Where: Room A0.21

### Lecture 6

- Kind: lecture
- On: 2027-03-08 09:00
- Done: 2027-03-08

## Topics

### Regression assumptions

#### Checks

- 2027-03-01 · Self · shaky

### Interactions in ANOVA

#### Checks

- 2027-03-02 · Problem set 3 · 5 of 5
`,
);

/** A moment on this computer's clock. */
const at = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime();

describe("reminders", () => {
  it("reminds of tomorrow's deadline in the evening, with its open steps", () => {
    const found = remindersOf(
      [statistics],
      DEFAULT_REMINDERS,
      at("2027-03-09", "08:00"),
    );
    const deadline = found.find((one) => one.key.startsWith("deadline"));
    expect(deadline).toMatchObject({
      title: "Problem set 4 is due tomorrow at 17:00",
      body: "Statistics with R · Hand-in\nStill to do: Questions 4 to 6",
      at: at("2027-03-09", "19:00"),
      until: at("2027-03-10", "00:00"),
      buttons: "deadline",
    });
    // Handed in: nothing to remind of.
    expect(found.filter((one) => one.title.startsWith("Report"))).toEqual([]);
  });

  it("gives an exam's reminder only Remind me in 1 hour", () => {
    const found = remindersOf(
      [statistics],
      DEFAULT_REMINDERS,
      at("2027-03-11", "08:00"),
    );
    expect(found.find((one) => one.title.startsWith("Midterm exam"))?.buttons).toBe(
      "later",
    );
  });

  it("reminds of a lecture a quarter of an hour before, not one that is done", () => {
    const found = remindersOf(
      [statistics],
      DEFAULT_REMINDERS,
      at("2027-03-09", "08:00"),
    );
    const lectures = found.filter((one) => one.key.startsWith("lecture"));
    expect(lectures).toEqual([
      expect.objectContaining({
        title: "Lecture 7: Mixed models at 09:00",
        body: "Statistics with R · Room A0.21",
        at: at("2027-03-09", "08:45"),
      }),
    ]);
    // Once it started, it is too late.
    expect(
      remindersOf([statistics], DEFAULT_REMINDERS, at("2027-03-09", "09:00")).filter(
        (one) => one.key.startsWith("lecture"),
      ),
    ).toEqual([]);
  });

  it("names the weak spots three days before an exam, when asked", () => {
    expect(
      remindersOf([statistics], DEFAULT_REMINDERS, at("2027-03-09", "08:00")).some(
        (one) => one.key.startsWith("exam"),
      ),
    ).toBe(false);
    const settings = { ...DEFAULT_REMINDERS, weakSpots: true, evening: "20:00" };
    const exam = remindersOf([statistics], settings, at("2027-03-09", "08:00")).find(
      (one) => one.key.startsWith("exam"),
    );
    expect(exam).toMatchObject({
      title: "Midterm exam in three days",
      body: "Statistics with R · Weak spots: Regression assumptions",
      at: at("2027-03-09", "20:00"),
    });
  });

  it("leaves out what is switched off", () => {
    expect(
      remindersOf(
        [statistics],
        { ...DEFAULT_REMINDERS, deadlines: false, lectures: false },
        at("2027-03-09", "08:00"),
      ),
    ).toEqual([]);
  });
});
