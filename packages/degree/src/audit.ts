import { itemsOf, type DatedItem } from "./tracker";
import {
  addDays,
  dateOf,
  daysBetween,
  mondayOf,
  type Check,
  type Course,
  type Day,
  type Deadline,
  type ItemKind,
  type Rating,
  type Topic,
  type TrackerItem,
} from "./year";

/** What a self-rating counts for, from 0 to 1. */
const RATING_VALUE: Record<Rating, number> = {
  solid: 1,
  "fairly-sure": 0.75,
  "getting-there": 0.55,
  shaky: 0.3,
};

/** What one check counts for, from 0 to 1. */
export function checkValue(check: Check): number {
  if (check.rating) return RATING_VALUE[check.rating];
  if (!check.score || check.score.total <= 0) return 0;
  return Math.min(1, check.score.done / check.score.total);
}

/** How sure a value from 0 to 1 is: 85% or more solid, 70% fairly sure, 50% getting there. */
export function ratingOf(value: number): Rating {
  if (value >= 0.85) return "solid";
  if (value >= 0.7) return "fairly-sure";
  if (value >= 0.5) return "getting-there";
  return "shaky";
}

/** How many of four bars a rating fills. */
export const BARS: Record<Rating, number> = {
  solid: 4,
  "fairly-sure": 3,
  "getting-there": 2,
  shaky: 1,
};

export interface Confidence {
  /** Null while the topic hasn't been checked. */
  rating: Rating | null;
  value: number;
  /** Since the check before the last: up, down, or about the same (null). */
  trend: "up" | "down" | null;
  /** The newest check. */
  last: Check | null;
}

/** The newest checks first. */
const newestFirst = (checks: Check[]) =>
  [...checks].sort((a, b) => b.on.localeCompare(a.on));

/**
 * How sure someone is of a topic: its last three checks, the newest counting three
 * times, the one before twice, the one before that once.
 */
export function confidenceOf(topic: Topic): Confidence {
  const checks = newestFirst(topic.checks);
  if (checks.length === 0) return { rating: null, value: 0, trend: null, last: null };
  const weights = [3, 2, 1];
  let sum = 0;
  let total = 0;
  checks.slice(0, 3).forEach((check, n) => {
    sum += checkValue(check) * weights[n];
    total += weights[n];
  });
  const value = sum / total;
  let trend: Confidence["trend"] = null;
  if (checks.length >= 2) {
    const change = checkValue(checks[0]) - checkValue(checks[1]);
    trend = change >= 0.1 ? "up" : change <= -0.1 ? "down" : null;
  }
  return { rating: ratingOf(value), value, trend, last: checks[0] };
}

/** Whether a topic is a weak spot: shaky, getting there or not checked yet. */
export const isWeak = (confidence: Confidence) =>
  confidence.rating === null ||
  confidence.rating === "shaky" ||
  confidence.rating === "getting-there";

/** The course's next exam: the first not handed in, today or later. */
export function nextExam(course: Course, today: Day): Deadline | null {
  return (
    course.deadlines
      .filter(
        (deadline) =>
          deadline.kind === "exam" &&
          deadline.status !== "handed-in" &&
          deadline.due >= today,
      )
      .sort((a, b) => a.due.localeCompare(b.due))[0] ?? null
  );
}

/** Whether an exam covers a topic: the one it names, or every exam when it names none. */
export const covers = (exam: Deadline, topic: Topic) =>
  !topic.for.trim() ||
  topic.for.trim().toLowerCase() === exam.title.trim().toLowerCase();

/** The topics an exam covers, and the rest. */
export function topicsFor(course: Course, exam: Deadline | null) {
  if (!exam) return { covered: course.topics, other: [] as Topic[] };
  return {
    covered: course.topics.filter((topic) => covers(exam, topic)),
    other: course.topics.filter((topic) => !covers(exam, topic)),
  };
}

/** How the covered topics of an exam stand: how many of each rating, and not checked. */
export function standing(topics: Topic[]) {
  const counts: Record<Rating | "unchecked", number> = {
    solid: 0,
    "fairly-sure": 0,
    "getting-there": 0,
    shaky: 0,
    unchecked: 0,
  };
  for (const topic of topics) counts[confidenceOf(topic).rating ?? "unchecked"]++;
  return counts;
}

/** The lectures a set of topics was taught in, as numbers, lowest and highest. */
export function lectureRange(topics: Topic[]): { from: number; to: number } | null {
  const numbers = topics
    .map((topic) => /^\D*?(\d+)\s*$/.exec(topic.lecture.trim()))
    .flatMap((found) => (found ? [Number(found[1])] : []));
  if (numbers.length === 0) return null;
  return { from: Math.min(...numbers), to: Math.max(...numbers) };
}

export interface WeakSpot {
  course: Course;
  topic: Topic;
  exam: Deadline;
  confidence: Confidence;
}

/** How weak, for sorting: shaky first, then getting there, then not checked. */
const weakness = (confidence: Confidence) =>
  confidence.rating === null ? 0.71 : confidence.value;

/**
 * The weak spots before the exams of the next `days` days: topics an exam covers that are
 * shaky, getting there or not checked yet. The weakest first, then the soonest exam.
 */
export function weakSpots(courses: Course[], today: Day, days = 28): WeakSpot[] {
  const found: WeakSpot[] = [];
  for (const course of courses) {
    const exam = nextExam(course, today);
    if (!exam || daysBetween(today, exam.due) > days) continue;
    for (const topic of topicsFor(course, exam).covered) {
      const confidence = confidenceOf(topic);
      if (isWeak(confidence)) found.push({ course, topic, exam, confidence });
    }
  }
  return found.sort(
    (a, b) =>
      weakness(a.confidence) - weakness(b.confidence) ||
      a.exam.due.localeCompare(b.exam.due),
  );
}

/** A step that closes the gap on a topic: something to read, redo or watch again. */
export interface GapStep {
  kind: ItemKind;
  /** "Re-read Field, chapter 8.3", made by the view from `source`. */
  source: string;
  /** What it was: an item of the tracker, or the source of a check. */
  item: DatedItem | null;
  /** The check it comes from, for an exercise to redo. */
  check: Check | null;
  takes: number | null;
}

const lectureNumber = (topic: Topic) => {
  const found = /^\D*?(\d+)\s*$/.exec(topic.lecture.trim());
  return found ? Number(found[1]) : null;
};

/** Whether a lecture's title names lecture `number`: "Lecture 5", "lecture 05: Dopamine". */
const isLecture = (title: string, number: number) =>
  new RegExp(`\\blecture\\s*0*${number}\\b`, "i").test(title);

/** The lecture a topic was taught in, by its number: the first in the tracker. */
export function lectureOf(course: Course, topic: Topic): DatedItem | null {
  const number = lectureNumber(topic);
  if (number === null) return null;
  return (
    itemsOf([course]).find(
      (entry) => entry.item.kind === "lecture" && isLecture(entry.item.title, number),
    ) ?? null
  );
}

/** The topics a lecture taught: those whose lecture its title names. */
export function topicsOfLecture(course: Course, lecture: TrackerItem): Topic[] {
  return course.topics.filter((topic) => {
    const number = lectureNumber(topic);
    return number !== null && isLecture(lecture.title, number);
  });
}

/**
 * What closes the gap on a topic: the readings of the week of its lecture, the scores
 * below full to redo, and the lecture's recording to watch again.
 */
export function gapSteps(course: Course, topic: Topic): GapStep[] {
  const steps: GapStep[] = [];
  const all = itemsOf([course]);
  const lecture = lectureOf(course, topic);
  if (lecture) {
    const monday = mondayOf(lecture.item.on);
    for (const entry of all)
      if (
        entry.item.kind === "reading" &&
        entry.item.on >= monday &&
        entry.item.on <= addDays(monday, 6)
      )
        steps.push({
          kind: "reading",
          source: entry.item.title,
          item: entry,
          check: null,
          takes: entry.item.takes,
        });
  }
  // The newest score of each source that wasn't full. Primer's practice (Quiz me's before it)
  // isn't work to redo: the topic's own row offers more practice.
  const seen = new Set<string>();
  for (const check of newestFirst(topic.checks)) {
    if (!check.score) continue;
    const key = check.source.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (
      check.score.done < check.score.total &&
      !/^(quiz me|primer)$/i.test(check.source.trim())
    )
      steps.push({
        kind: "exercise",
        source: check.source,
        item: null,
        check,
        takes: 30,
      });
  }
  if (lecture && lecture.item.recording.trim())
    steps.push({
      kind: "lecture",
      source: lecture.item.title,
      item: lecture,
      check: null,
      takes: lecture.item.takes,
    });
  return steps;
}

/**
 * The days to put `count` things on before `before`: each time the weekday from today on
 * with the fewest open items, counting the ones already put there. Today when there's
 * no weekday left.
 */
export function roomyDays(
  all: DatedItem[],
  today: Day,
  before: Day,
  count: number,
): Day[] {
  const open = new Map<Day, number>();
  for (const entry of all)
    if (entry.item.done === null)
      open.set(entry.item.on, (open.get(entry.item.on) ?? 0) + 1);
  const candidates: Day[] = [];
  for (let day = today; day < before && candidates.length < 60; day = addDays(day, 1)) {
    const weekday = dateOf(day).getDay();
    if (weekday !== 0 && weekday !== 6) candidates.push(day);
  }
  if (candidates.length === 0) candidates.push(today);
  const days: Day[] = [];
  for (let n = 0; n < count; n++) {
    let best = candidates[0];
    for (const day of candidates)
      if ((open.get(day) ?? 0) < (open.get(best) ?? 0)) best = day;
    days.push(best);
    open.set(best, (open.get(best) ?? 0) + 1);
  }
  return days;
}
