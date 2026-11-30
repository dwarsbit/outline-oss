# The degree format

A degree is a project of the app `outline` in a Scholarkit account: a few
Markdown files that Outline reads and writes, and that any other tool can
read too. This page says what Outline writes and what it reads.

This is version 1 of the format, from Outline 0.1. It may still change
before Outline 1.0. When it does, Outline brings an older degree along the
first time it opens it, and says so.

## A degree

```text
Physics bachelor/
├── degree.md
├── Year 1/
│   ├── year.md
│   ├── Calculus.md
│   ├── Mechanics.md
│   └── Study skills.md
└── Year 2/
    ├── year.md
    └── Quantum mechanics.md
```

- The project's name is the degree's name, such as "Physics bachelor".
- `degree.md` says that the project is a degree, and in which version of
  the format.
- Every folder with a `year.md` is a year of the degree: an academic year
  with its own days and periods. Its other Markdown files are its
  courses, one file each, named after the course. A course holds its
  deadlines. Readings, exercises, lectures and topics will join them in
  later versions of Outline, each in a section of its own.

Outline keeps everything it doesn't know as it was written: other files
and folders, other front matter lines, other sections of a course and
other lines of a deadline.

## `degree.md`

```markdown
---
outline: 1
---

Anything you like: Outline keeps it.
```

| Key       | Value                    |
| --------- | ------------------------ |
| `outline` | The format version: `1`. |

## `year.md`

```markdown
---
title: Year 1
starts: 2026-09-01
ends: 2027-07-04
---

## Periods

- Semester 1 · 2026-09-01 to 2027-01-31
- Semester 2 · 2027-02-01 to 2027-07-04

Anything else you like: Outline keeps it.
```

| Key      | Value                                              |
| -------- | -------------------------------------------------- |
| `title`  | The year's name. Without it, the folder's name is. |
| `starts` | The year's first day, as `YYYY-MM-DD`.             |
| `ends`   | The year's last day, as `YYYY-MM-DD`.              |

A folder whose `year.md` has no first and last day Outline can read
isn't a year.

The `## Periods` section splits the year into semesters, trimesters,
blocks or whatever the university calls them: one line each, with the
period's name, `·`, and its first and last day joined by `to`.
Periods may leave days between them, as for a holiday. A year without
the section isn't split.

Weeks run Monday to Sunday. Week 1 of a year or a period is the week
that holds its first day.

## A course

```markdown
---
title: Cognitive neuroscience
color: violet
periods: Semester 2
---

Anything you like about the course: Outline keeps it.

## Deadlines

### Literature review

- Kind: hand-in
- Due: 2027-03-26 17:00
- Weight: 25%
- Status: in progress
- Length: 2,500 to 3,000 words, APA 7
- Hand in: PDF via the course page

Your own notes on the deadline: Outline keeps them.

#### Plan

- [x] Pick 10 to 15 sources · 2027-03-05
- [x] Read and annotate sources · 2027-03-12
- [ ] Draft sections 1 and 2 · 2027-03-16
- [ ] Full draft · 2027-03-23
- [ ] Revise, check references, hand in · 2027-03-26
```

The front matter:

| Key       | Value                                                                                                                                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`   | The course's name. Without it, the file's name is.                                                                                                                                                                      |
| `color`   | The course's color: `blue`, `violet`, `pink`, `green`, `orange`, `teal`, `red` or `gray`. Without it, or with another value, the course is gray.                                                                        |
| `periods` | The periods of its year the course runs in, by name: one (`Semester 2`), or the first and the last joined by `to` (`Block 1 to Block 3`). Without it, or with a period the year doesn't have, the course runs all year. |

The file's name is the course's name when the course is made. Renaming
the course in Outline changes `title`, not the file's name. Renaming a
period in Outline changes the courses that name it.

### Deadlines

Every `###` heading under `## Deadlines` is a deadline, and its text is
the deadline's name. A list of `Key: value` lines follows it, in any
order. Outline reads the keys without regard to case and writes them as
in the table.

| Key       | Value                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `Kind`    | `exam`, `hand-in` or `presentation`. Anything else reads as `hand-in`.                                                                       |
| `Due`     | The day, as `YYYY-MM-DD`, and optionally the time, as `HH:MM` in 24 hours. A deadline without a day Outline can read is kept, but not shown. |
| `Weight`  | What the deadline counts for, as written: `25%`, `pass or fail`. Optional. A weight with a percentage above zero is graded.                  |
| `Status`  | `not started`, `in progress`, `ready` or `handed in`. Without it, `not started`.                                                             |
| `Length`  | How long the work should be, as written. Optional.                                                                                           |
| `Hand in` | Where or how it is handed in, as written. Optional.                                                                                          |

The paragraphs after the list are the deadline's notes.

A `#### Plan` heading under a deadline holds its work-back plan: a task
list, one step a line, with the day it should be done by after `·`, as
`YYYY-MM-DD`. A step without a day is fine. `[x]` marks a step done.

Lines Outline doesn't know, under a deadline or in its plan, are kept as
written.

## What Outline works out

Outline writes nothing but the files above. What it shows and doesn't
write down it works out each time:

- The year and the period of today, and the week of each.
- Which deadlines are due this week and in the next two.
- Busy weeks: two weeks in a row that hold three graded deadlines or
  more, or one week with two.
- Whether a deadline is behind its plan: a step not done whose day has
  passed.
