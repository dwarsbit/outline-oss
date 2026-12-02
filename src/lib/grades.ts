import { formatNumber, msg, t } from "@scholarkit/i18n";
import type { Course, Deadline, Scale } from "./year";

/**
 * Grades so far: a course's graded deadlines with the grades they got, the
 * grade over what is marked, and what the rest needs for a pass or a goal.
 * A grade is kept as written (`Grade` in docs/format.md) and read here as a
 * number on its course's scale: 1 to 10, a percentage, US grade points or UK
 * marks.
 */

interface ScaleInfo {
  min: number;
  max: number;
  /** The usual lowest pass, when the course gives none. */
  pass: number;
  /** What a needed grade is rounded up to. */
  step: number;
}

const SCALE_INFO: Record<Scale, ScaleInfo> = {
  ten: { min: 1, max: 10, pass: 5.5, step: 0.1 },
  percent: { min: 0, max: 100, pass: 50, step: 1 },
  letters: { min: 0, max: 4, pass: 1, step: 0.1 },
  uk: { min: 0, max: 100, pass: 40, step: 1 },
};

/** US letters as grade points, highest first. */
const LETTERS: Array<[string, number]> = [
  ["A+", 4],
  ["A", 4],
  ["A-", 3.7],
  ["B+", 3.3],
  ["B", 3],
  ["B-", 2.7],
  ["C+", 2.3],
  ["C", 2],
  ["C-", 1.7],
  ["D+", 1.3],
  ["D", 1],
  ["D-", 0.7],
  ["F", 0],
];

/** UK classes: their lowest mark, and the mark a class on its own counts as. */
const CLASSES: Array<{ name: string; from: number; counts: number; words: RegExp }> = [
  { name: "First", from: 70, counts: 75, words: /^(first|1st)( class)?$/ },
  { name: "2:1", from: 60, counts: 65, words: /^(2:1|2\.1|upper second)( class)?$/ },
  { name: "2:2", from: 50, counts: 55, words: /^(2:2|2\.2|lower second)( class)?$/ },
  { name: "Third", from: 40, counts: 45, words: /^(third|3rd)( class)?$/ },
  { name: "Fail", from: 0, counts: 30, words: /^fail(ed)?$/ },
];

const SCALE_LABELS: Record<Scale, string> = {
  ten: msg("1 to 10"),
  percent: msg("Percentage"),
  letters: msg("US letters"),
  uk: msg("UK classes"),
};
export const scaleLabel = (scale: Scale) => t(SCALE_LABELS[scale]);

const toNumber = (text: string) => Number(text.replace(",", "."));
const NUMBER = /^\d+(?:[.,]\d+)?$/;

/** "41 of 50" or "41/50" as a share from 0 to 1. */
function share(text: string): number | null {
  const found = /^(\d+(?:[.,]\d+)?)\s*(?:of|\/)\s*(\d+(?:[.,]\d+)?)$/i.exec(text);
  if (!found) return null;
  const total = toNumber(found[2]);
  return total > 0 ? Math.min(1, toNumber(found[1]) / total) : null;
}

/** A grade as a number on its scale, or null when it can't be read. */
export function readGrade(scale: Scale, written: string | undefined): number | null {
  const text = (written ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;
  const { min, max } = SCALE_INFO[scale];
  const inRange = (value: number) => (value >= min && value <= max ? value : null);
  const part = share(text);
  if (scale === "letters") {
    const letter = LETTERS.find(([name]) => name.toLowerCase() === text);
    if (letter) return letter[1];
    return NUMBER.test(text) ? inRange(toNumber(text)) : null;
  }
  if (scale === "uk") {
    const named = CLASSES.find((one) => one.words.test(text));
    if (named) return named.counts;
  }
  if (part !== null) return min + part * (max - min);
  const percent = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(text);
  if (percent) return scale === "ten" ? null : inRange(toNumber(percent[1]));
  return NUMBER.test(text) ? inRange(toNumber(text)) : null;
}

/** The scale a course's grades suggest when it names none: 1 to 10 when nothing says otherwise. */
export function scaleOf(course: Course): Scale {
  if (course.scale) return course.scale;
  const written = course.deadlines
    .map((deadline) => deadline.grade?.trim().toLowerCase() ?? "")
    .filter(Boolean);
  if (written.some((text) => LETTERS.some(([name]) => name.toLowerCase() === text)))
    return "letters";
  if (written.some((text) => CLASSES.some((one) => one.words.test(text)))) return "uk";
  if (
    written.some(
      (text) => text.endsWith("%") || (NUMBER.test(text) && toNumber(text) > 10),
    )
  )
    return "percent";
  return "ten";
}

/** The letter for grade points: the highest whose points it reaches. */
function letterOf(points: number): string {
  const bounds: Array<[string, number]> = [
    ["A", 3.85],
    ["A-", 3.5],
    ["B+", 3.15],
    ["B", 2.85],
    ["B-", 2.5],
    ["C+", 2.15],
    ["C", 1.85],
    ["C-", 1.5],
    ["D+", 1.15],
    ["D", 0.85],
    ["D-", 0.5],
  ];
  return bounds.find(([, from]) => points >= from)?.[0] ?? "F";
}

/** The UK class of a mark. */
export const classOf = (mark: number) =>
  CLASSES.find((one) => mark >= one.from)?.name ?? "Fail";

/** A grade on its scale for reading: "7.2", "72%", "B+", "65 (2:1)". */
export function formatGrade(scale: Scale, value: number): string {
  if (scale === "ten")
    return formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (scale === "percent") return `${formatNumber(Math.round(value))}%`;
  if (scale === "letters") return letterOf(value);
  const mark = Math.round(value);
  return `${formatNumber(mark)} (${classOf(mark)})`;
}

/**
 * The least grade that reaches a value, for reading: rounded up to the
 * scale's step, and for letters the lowest letter that reaches it.
 */
function formatNeeded(scale: Scale, value: number): string {
  if (scale === "letters") {
    const letter = [...LETTERS]
      .reverse()
      .find(([name, points]) => name !== "A+" && points >= value - 1e-9);
    return letter?.[0] ?? "A";
  }
  const { step } = SCALE_INFO[scale];
  const rounded = Math.ceil(value / step - 1e-9) * step;
  return scale === "uk"
    ? formatNumber(Math.round(rounded))
    : formatGrade(scale, rounded);
}

/** A deadline's weight as a percentage, or null when it isn't graded: "25%" is 25. */
export function weightOf(deadline: Deadline): number | null {
  const found = /(\d+(?:[.,]\d+)?)\s*%/.exec(deadline.weight);
  const weight = found ? toNumber(found[1]) : 0;
  return weight > 0 ? weight : null;
}

/** What the rest of a course needs to reach a grade. */
export type Need =
  /** Reached whatever the rest gets. */
  | { kind: "safe" }
  /** Out of reach, even with the best grades on the rest. */
  | { kind: "out-of-reach" }
  /** The grade needed on average over the rest, for reading. */
  | { kind: "need"; grade: string; value: number }
  /** Nothing is left: it was reached, or not. */
  | { kind: "final"; met: boolean };

export interface GradedDeadline {
  deadline: Deadline;
  /** Its weight, in percent. */
  weight: number;
  /** Its grade on the scale; null until marked. */
  grade: number | null;
}

export interface Standing {
  scale: Scale;
  graded: GradedDeadline[];
  /** The weights of every graded deadline together, in percent: 100 when the syllabus adds up. */
  total: number;
  /** The weights of those with a grade. */
  marked: number;
  /** The grade over what is marked; null before any grade. */
  soFar: number | null;
  pass: number;
  goal: number | null;
  toPass: Need;
  toGoal: Need | null;
  /** Every graded deadline has its grade. */
  final: boolean;
  /** Whether it passed, once final; null before. */
  passed: boolean | null;
}

/** How a course stands: its grade so far and what the rest needs. */
export function standingOf(course: Course): Standing {
  const scale = scaleOf(course);
  const info = SCALE_INFO[scale];
  const graded: GradedDeadline[] = course.deadlines.flatMap((deadline) => {
    const weight = weightOf(deadline);
    return weight === null
      ? []
      : [{ deadline, weight, grade: readGrade(scale, deadline.grade) }];
  });
  graded.sort((a, b) => a.deadline.due.localeCompare(b.deadline.due));
  const total = graded.reduce((sum, one) => sum + one.weight, 0);
  const done = graded.filter((one) => one.grade !== null);
  const marked = done.reduce((sum, one) => sum + one.weight, 0);
  const points = done.reduce((sum, one) => sum + one.weight * one.grade!, 0);
  const soFar = marked > 0 ? points / marked : null;
  const pass = readGrade(scale, course.pass) ?? info.pass;
  const goal = readGrade(scale, course.goal);
  const final = total > 0 && marked === total;

  const need = (target: number): Need => {
    if (final) return { kind: "final", met: (soFar ?? 0) >= target - 1e-9 };
    const rest = total - marked;
    // Nothing graded at all: there is no rest to need anything of.
    if (rest <= 0) return { kind: "final", met: false };
    const value = (target * total - points) / rest;
    if (value <= info.min + 1e-9) return { kind: "safe" };
    if (value > info.max + 1e-9) return { kind: "out-of-reach" };
    return { kind: "need", grade: formatNeeded(scale, value), value };
  };

  return {
    scale,
    graded,
    total,
    marked,
    soFar,
    pass,
    goal,
    toPass: need(pass),
    toGoal: goal === null ? null : need(goal),
    final,
    passed: final ? (soFar ?? 0) >= pass - 1e-9 : null,
  };
}

export interface YearCredits {
  /** Credits of the courses passed. */
  earned: number;
  /** Credits of every course that has some. */
  total: number;
  /** The credit-weighted grade of the courses passed or failed, when they share one scale. */
  average: { scale: Scale; value: number; courses: number } | null;
}

/** The credits a year's courses earned, and their average where it can be taken. */
export function creditsOf(courses: Course[]): YearCredits {
  let earned = 0;
  let total = 0;
  const finished: Array<{ scale: Scale; value: number; credits: number }> = [];
  for (const course of courses) {
    const credits = course.credits ?? 0;
    total += credits;
    const standing = standingOf(course);
    if (standing.passed) earned += credits;
    if (standing.final && standing.soFar !== null)
      finished.push({
        scale: standing.scale,
        value: standing.soFar,
        credits: credits || 1,
      });
  }
  const scales = new Set(finished.map((one) => one.scale));
  const weight = finished.reduce((sum, one) => sum + one.credits, 0);
  const average =
    finished.length > 0 && scales.size === 1
      ? {
          scale: finished[0].scale,
          value:
            finished.reduce((sum, one) => sum + one.value * one.credits, 0) / weight,
          courses: finished.length,
        }
      : null;
  return { earned, total, average };
}

/** A grade someone can type for a scale, as a hint. */
export function gradeExample(scale: Scale): string {
  return {
    ten: t("7.5"),
    percent: t("72%"),
    letters: t("B+"),
    uk: t("65 or 2:1"),
  }[scale];
}
