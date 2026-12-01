import {
  addDays,
  dateOf,
  type Course,
  type Day,
  type ItemKind,
  type TrackerItem,
} from "./year";

/** An item with the course it belongs to. */
export interface DatedItem {
  course: Course;
  item: TrackerItem;
}

const KIND_ORDER: Record<ItemKind, number> = { lecture: 0, reading: 1, exercise: 2 };

/** Every item of the courses, by day: timed ones first on a day, in time order. */
export function itemsOf(courses: Course[]): DatedItem[] {
  return courses
    .flatMap((course) => course.items.map((item) => ({ course, item })))
    .sort(
      (a, b) =>
        a.item.on.localeCompare(b.item.on) ||
        (a.item.time ?? "24:00").localeCompare(b.item.time ?? "24:00") ||
        KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] ||
        a.item.title.localeCompare(b.item.title),
    );
}

/** The items on a day. */
export const onDay = (all: DatedItem[], day: Day) =>
  all.filter((entry) => entry.item.on === day);

/** The items of the week that starts on `monday`. */
export const inWeek = (all: DatedItem[], monday: Day) => {
  const sunday = addDays(monday, 6);
  return all.filter((entry) => entry.item.on >= monday && entry.item.on <= sunday);
};

/**
 * Whether an item slipped: not done, and its day has passed. A lecture slips only when
 * it has a recording to watch; one without is gone with its day.
 */
export function isSlipped(item: TrackerItem, today: Day): boolean {
  return (
    item.done === null &&
    item.on < today &&
    (item.kind !== "lecture" || item.recording.trim() !== "")
  );
}

/** What slipped from `since` (the year's first day, say) to yesterday. */
export const slipped = (all: DatedItem[], today: Day, since: Day) =>
  all.filter((entry) => entry.item.on >= since && isSlipped(entry.item, today));

const isWeekday = (day: Day) => {
  const weekday = dateOf(day).getUTCDay();
  return weekday !== 0 && weekday !== 6;
};

/**
 * The day to move what slipped to: of today and the six days after it, the weekday with
 * the fewest things still to do, the earliest of those that tie.
 */
export function roomiestDay(all: DatedItem[], today: Day): Day {
  let best: Day = today;
  let fewest = Infinity;
  for (let n = 0; n < 7; n++) {
    const day = addDays(today, n);
    if (!isWeekday(day)) continue;
    const count = onDay(all, day).filter((entry) => entry.item.done === null).length;
    if (count < fewest) {
      best = day;
      fewest = count;
    }
  }
  return best;
}

/** About how long the items not done yet take, in minutes; null when none says. */
export function minutesLeft(items: DatedItem[]): number | null {
  const timed = items.filter(
    (entry) => entry.item.done === null && entry.item.takes !== null,
  );
  return timed.length === 0
    ? null
    : timed.reduce((sum, entry) => sum + (entry.item.takes ?? 0), 0);
}

/** How a kind of item stands: done of all, and the pages or questions in them. */
export interface KindSummary {
  done: number;
  total: number;
  /** Pages of the readings, questions of the exercises; null when none has a count. */
  units: { done: number; total: number } | null;
  /** Lectures with a recording, whose day has come, not watched yet. */
  toWatch: number;
}

/** How each kind of item stands in a list, such as a week's. */
export function summarize(
  items: DatedItem[],
  today: Day,
): Record<ItemKind, KindSummary> {
  const empty = (): KindSummary => ({ done: 0, total: 0, units: null, toWatch: 0 });
  const summary: Record<ItemKind, KindSummary> = {
    reading: empty(),
    exercise: empty(),
    lecture: empty(),
  };
  for (const { item } of items) {
    const kind = summary[item.kind];
    kind.total += 1;
    if (item.done !== null) kind.done += 1;
    if (item.progress && item.kind !== "lecture") {
      kind.units ??= { done: 0, total: 0 };
      kind.units.total += item.progress.total;
      kind.units.done += item.done !== null ? item.progress.total : item.progress.done;
    }
    if (
      item.kind === "lecture" &&
      item.done === null &&
      item.recording.trim() &&
      item.on <= today
    )
      kind.toWatch += 1;
  }
  return summary;
}

/** An item marked done today, or not done again. */
export function toggleDone(item: TrackerItem, today: Day): TrackerItem {
  if (item.done !== null) return { ...item, done: null };
  return {
    ...item,
    done: today,
    progress: item.progress ? { ...item.progress, done: item.progress.total } : null,
  };
}
