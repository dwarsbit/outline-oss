import { addDays, mondayOf, newDegreeFile, writeYear, type Day } from "./year";

/**
 * The demo's degree, in week 7 of the second semester of its second year on
 * the day it is first opened: five courses with their deadlines, tracker and topics,
 * as a student would have them in March, and a first year behind them. The days are worked
 * out from `today`, so the demo always looks the same.
 */
export function sampleDegree(today: Day): Record<string, string> {
  const monday = mondayOf(today);
  const second = addDays(monday, -42);
  const starts = addDays(second, -22 * 7);
  const ends = addDays(second, 20 * 7 - 1);
  const lastYear = (day: Day) => addDays(day, -52 * 7);
  // A day of this week and the ones after it: week 0 is this week.
  const on = (week: number, weekday: number) => addDays(monday, week * 7 + weekday);
  const d = (day: number) => addDays(today, day);

  return {
    "degree.md": newDegreeFile(),
    "Year 1/year.md": writeYear(undefined, {
      folder: "Year 1",
      name: "Year 1",
      starts: lastYear(starts),
      ends: lastYear(ends),
      periods: [
        {
          name: "Semester 1",
          starts: lastYear(starts),
          ends: lastYear(addDays(second, -1)),
        },
        { name: "Semester 2", starts: lastYear(second), ends: lastYear(ends) },
      ],
    }),
    "Year 1/Introduction to psychology.md": `---
title: Introduction to psychology
color: orange
periods: Semester 1
credits: 5
---

## Deadlines

### Final exam

- Kind: exam
- Due: ${lastYear(on(-9, 2))} 09:00
- Weight: 100%
- Grade: 7.4
- Status: handed in
`,
    "Year 2/year.md": writeYear(undefined, {
      folder: "Year 2",
      name: "Year 2",
      starts,
      ends,
      periods: [
        { name: "Semester 1", starts, ends: addDays(second, -1) },
        { name: "Semester 2", starts: second, ends },
      ],
    }),
    "Year 2/Study skills.md": `---
title: Study skills
color: teal
credits: 3
---

Runs all year, one session a month.

## Deadlines

### Learning portfolio, part 1

- Kind: hand-in
- Due: ${on(-10, 4)} 17:00
- Weight: pass or fail
- Status: handed in

### Learning portfolio, part 2

- Kind: hand-in
- Due: ${on(11, 4)} 17:00
- Weight: pass or fail
`,
    "Year 2/Statistics with R.md": `---
title: Statistics with R
color: blue
periods: Semester 2
grading: 1 to 10
goal: 7.5
credits: 6
---

Lectures on Mondays, lab on Thursdays.

## Deadlines

### Problem set 3

- Kind: hand-in
- Due: ${on(-1, 3)} 23:59
- Weight: 5%
- Grade: 8
- Status: handed in

### Problem set 4

- Kind: hand-in
- Due: ${on(0, 3)} 23:59
- Weight: 5%
- Status: in progress

#### Plan

- [x] Questions 1 to 3 · ${d(-2)}
- [ ] Questions 4 to 6 · ${d(0)}
- [ ] Check the R output and hand in · ${on(0, 3)}

### Midterm exam

- Kind: exam
- Due: ${on(2, 0)} 09:00
- Weight: 30%
- Hand in: Sports hall, bring a calculator

Covers lectures 1 to 6.

### Problem set 5

- Kind: hand-in
- Due: ${on(4, 3)} 23:59
- Weight: 5%

### Final exam

- Kind: exam
- Due: ${on(13, 1)} 13:30
- Weight: 55%

## Tracker

### Lecture 6: Linear models

- Kind: lecture
- On: ${on(-1, 0)} 09:00
- Takes: 1 h 30 min
- Where: Room A0.21
- Recording: yes
- Done: ${on(-1, 0)}

### Field (2018), chapter 8.2: The linear model

- Kind: reading
- On: ${on(-1, 1)}
- ISBN: 9781526419521
- Pages: 14 of 14
- Takes: 40 min
- Done: ${on(-1, 1)}

### Field, chapter 8 exercises

- Kind: exercise
- On: ${on(-1, 3)}
- Questions: 2 of 6
- Takes: 1 h

### Field (2018), chapter 8.3: Assumptions of the linear model

- Kind: reading
- On: ${on(-1, 4)}
- ISBN: 9781526419521
- Pages: 0 of 18
- Takes: 50 min

### Lecture 7: Mixed models

- Kind: lecture
- On: ${d(0)} 09:00
- Takes: 1 h 35 min
- Where: Room A0.21
- Recording: yes

### Problem set 4, questions 4 to 6

- Kind: exercise
- On: ${d(0)}
- Questions: 0 of 3
- Takes: 1 h 30 min
- For: Problem set 4

### Field, chapter 9 exercises

- Kind: exercise
- On: ${d(2)}
- Questions: 0 of 6
- Takes: 1 h

### Lecture 8: Generalized linear models

- Kind: lecture
- On: ${d(7)} 09:00
- Takes: 1 h 30 min
- Where: Room A0.21
- Recording: yes

## Topics

### Probability and distributions

- Lecture: 1

#### Checks

- ${d(-30)} · Self · fairly sure
- ${d(-15)} · Quiz me · 5 of 5

### t-tests

- Lecture: 2

#### Checks

- ${d(-24)} · Problem set 1 · 6 of 6

### One-way ANOVA

- Lecture: 3

#### Checks

- ${d(-16)} · Problem set 2 · 4 of 5 · Forgot the post-hoc correction

### Interactions in ANOVA

- Lecture: 4

#### Checks

- ${d(-20)} · Self · fairly sure
- ${d(-10)} · Self · getting there · Reading the interaction plot

### Power analysis

- Lecture: 5

### Regression assumptions

- Lecture: 6
- Covers: Linearity, independence, equal variance, normal residuals

#### Checks

- ${d(-8)} · Self · getting there · QQ plot: what counts as bad?
- ${d(-4)} · Problem set 3 · 2 of 5 · Mixed up equal variance and normal residuals

### Mixed models

- Lecture: 7
- For: Final exam
`,
    "Year 2/Cognitive neuroscience.md": `---
title: Cognitive neuroscience
color: violet
periods: Semester 2
credits: 5
---

## Deadlines

### Quiz 1

- Kind: exam
- Due: ${on(-4, 1)} 11:00
- Weight: 10%
- Grade: 6.8
- Status: handed in

### Literature review

- Kind: hand-in
- Due: ${on(1, 4)} 17:00
- Weight: 25%
- Status: in progress
- Length: 2,500 to 3,000 words, APA 7
- Hand in: PDF via the course page

#### Plan

- [x] Pick 10 to 15 sources · ${d(-11)}
- [x] Read and annotate sources · ${d(-4)}
- [ ] Draft sections 1 and 2 · ${d(-1)}
- [ ] Full draft · ${on(1, 1)}
- [ ] Revise, check references, hand in · ${on(1, 4)}

### Quiz 2

- Kind: exam
- Due: ${on(6, 1)} 11:00
- Weight: 10%

### Final paper

- Kind: hand-in
- Due: ${on(12, 4)} 17:00
- Weight: 55%

## Tracker

### Lecture 6: Attention

- Kind: lecture
- On: ${d(-7)} 11:00
- Where: Room C1.12
- Done: ${d(-7)}

### Quiz: predictive coding

- Kind: exercise
- On: ${d(-1)}
- Questions: 5 of 5
- Takes: 20 min
- Done: ${d(-1)}

### Lecture 7: Predictive coding

- Kind: lecture
- On: ${d(0)} 11:00
- Takes: 1 h 45 min
- Where: Room C1.12
- Done: ${d(0)}

### Clark (2013), Whatever next? Predictive brains, situated agents and the future of cognitive science

- Kind: reading
- On: ${d(0)}
- DOI: 10.1017/S0140525X12000477
- Pages: 12 of 24
- Takes: 40 min
- For: Literature review

## Topics

### Attention

- Lecture: 6
- For: Quiz 2

#### Checks

- ${d(-6)} · Self · fairly sure

### Predictive coding

- Lecture: 7
- For: Quiz 2

#### Checks

- ${d(-1)} · Quiz: predictive coding · 5 of 5
`,
    "Year 2/Philosophy of mind.md": `---
title: Philosophy of mind
color: pink
periods: Semester 2
credits: 5
---

## Deadlines

### Essay 1

- Kind: hand-in
- Due: ${on(-2, 3)} 12:00
- Weight: 20%
- Grade: 5.1
- Status: handed in

### Essay 2

- Kind: hand-in
- Due: ${on(2, 3)} 12:00
- Weight: 40%
- Length: 2,000 words

### Seminar talk

- Kind: presentation
- Due: ${on(8, 3)} 13:30
- Weight: 10%

### Take-home exam

- Kind: exam
- Due: ${on(13, 4)} 12:00
- Weight: 30%

## Tracker

### Chalmers (1995), Facing up to the problem of consciousness

- Kind: reading
- On: ${d(1)}
- Pages: 0 of 23
- Takes: 50 min
- For: Essay 2

### Seminar 6: Functionalism and its critics

- Kind: lecture
- On: ${d(2)} 13:30
- Where: Room B2.04

Prepare two questions.
`,
    "Year 2/Research methods II.md": `---
title: Research methods II
color: green
periods: Semester 2
credits: 5
---

## Deadlines

### Ethics form

- Kind: hand-in
- Due: ${on(-3, 4)} 17:00
- Weight: pass or fail
- Status: handed in

### Pre-registration

- Kind: hand-in
- Due: ${on(0, 4)} 17:00
- Weight: pass or fail
- Status: ready

### Group presentation

- Kind: presentation
- Due: ${on(3, 2)} 10:00
- Weight: 30%

### Research report

- Kind: hand-in
- Due: ${on(9, 4)} 17:00
- Weight: 70%

## Tracker

### Pre-registration: final check of the hypotheses

- Kind: exercise
- On: ${d(1)}
- Takes: 30 min
- For: Pre-registration

### Lakens (2017), Equivalence tests

- Kind: reading
- On: ${d(3)}
- DOI: 10.1177/1948550617697177
- Pages: 0 of 11
- Takes: 30 min
`,
  };
}

/** The demo degree's name, as a student would call it. */
export const SAMPLE_NAME = "Psychology bachelor";
