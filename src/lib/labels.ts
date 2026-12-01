import { formatDate, formatRelative, msg, t, tn } from "@scholarkit/i18n";
import {
  daysBetween,
  dateOf,
  type CourseColor,
  type Day,
  type DeadlineKind,
  type DeadlineStatus,
  type ItemKind,
} from "./year";

const KIND_LABELS: Record<DeadlineKind, string> = {
  exam: msg("Exam"),
  "hand-in": msg("Hand-in"),
  presentation: msg("Presentation"),
};
export const kindLabel = (kind: DeadlineKind) => t(KIND_LABELS[kind]);

const KIND_PLURALS: Record<DeadlineKind, string> = {
  exam: msg("Exams"),
  "hand-in": msg("Hand-ins"),
  presentation: msg("Presentations"),
};
export const kindPlural = (kind: DeadlineKind) => t(KIND_PLURALS[kind]);

const STATUS_LABELS: Record<DeadlineStatus, string> = {
  "not-started": msg("Not started"),
  "in-progress": msg("In progress"),
  ready: msg("Ready to hand in"),
  "handed-in": msg("Handed in"),
};
export const statusLabel = (status: DeadlineStatus) => t(STATUS_LABELS[status]);

const ITEM_LABELS: Record<ItemKind, string> = {
  reading: msg("Reading"),
  exercise: msg("Exercise"),
  lecture: msg("Lecture"),
};
export const itemLabel = (kind: ItemKind) => t(ITEM_LABELS[kind]);

const ITEM_PLURALS: Record<ItemKind, string> = {
  reading: msg("Readings"),
  exercise: msg("Exercises"),
  lecture: msg("Lectures"),
};
export const itemPlural = (kind: ItemKind) => t(ITEM_PLURALS[kind]);

/** "12 of 24 pages", "3 of 6 questions". */
export const progressLabel = (kind: ItemKind, done: number, total: number) =>
  kind === "exercise"
    ? tn(total, "{done} of {count} question", "{done} of {count} questions", { done })
    : tn(total, "{done} of {count} page", "{done} of {count} pages", { done });

/** "40 min", "2 h", "1 h 35 min": about how long something takes. */
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return t("{minutes} min", { minutes: rest });
  if (rest === 0) return t("{hours} h", { hours });
  return t("{hours} h {minutes} min", { hours, minutes: rest });
}

/** "Tue", for a day of this week. */
export const weekday = (day: Day) => formatDate(dateOf(day), { weekday: "short" });

/** "Thu" for a day in the coming week, else "Mar 18". */
export const nearDay = (day: Day, today: Day) => {
  const days = daysBetween(today, day);
  return days >= 0 && days < 7 ? weekday(day) : monthDay(day);
};

const COLOR_LABELS: Record<CourseColor, string> = {
  blue: msg("Blue"),
  violet: msg("Violet"),
  pink: msg("Pink"),
  green: msg("Green"),
  orange: msg("Orange"),
  teal: msg("Teal"),
  red: msg("Red"),
  gray: msg("Gray"),
};
export const colorLabel = (color: CourseColor) => t(COLOR_LABELS[color]);

/** The CSS color of a course. */
export const courseColor = (color: CourseColor) => `var(--course-${color})`;

/** "Thu, Mar 18", for lists. */
export const shortDay = (day: Day) =>
  formatDate(dateOf(day), { weekday: "short", month: "short", day: "numeric" });

/** "Mar 18", for the plan. */
export const monthDay = (day: Day) =>
  formatDate(dateOf(day), { month: "short", day: "numeric" });

/** "Friday, March 26", with the time after it when there is one. */
export const longDay = (day: Day, time: string | null = null) => {
  const date = formatDate(dateOf(day), {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  return time ? t("{date}, {time}", { date, time }) : date;
};

/** "February 1 to June 20". */
export const dayRange = (from: Day, to: Day) =>
  t("{from} to {to}", {
    from: formatDate(dateOf(from), { month: "long", day: "numeric" }),
    to: formatDate(dateOf(to), { month: "long", day: "numeric" }),
  });

/** "today", "in 2 days", "in 3 weeks", "4 days ago": how far a day is from today. */
export function fromToday(day: Day, today: Day): string {
  const days = daysBetween(today, day);
  if (Math.abs(days) >= 21)
    return formatRelative(Math.round(days / 7), "week", { numeric: "always" });
  return formatRelative(days, "day", { numeric: "auto" });
}
