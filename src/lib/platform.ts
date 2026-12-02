import type { PlatformEvent } from "./ics";
import type {
  CalendarChange,
  CalendarRef,
  Course,
  Day,
  Deadline,
  TrackerItem,
  Year,
} from "./year";

/**
 * Stay in sync with your learning platform: the calendar link of Brightspace, Canvas, Moodle
 * or Blackboard, kept in step with the degree. Each event goes to the course it names, as a
 * deadline, a reading or a lecture with the event's id (`Calendar`). A new event is added and
 * marked new, one that moved is changed and marked with its old day, one the platform no
 * longer has is marked removed and never deleted. Your notes, plans and status stay.
 */

/** The platform a calendar link is from, by its address; null when it can't tell. */
export function platformName(link: string): string | null {
  const text = link.toLowerCase();
  if (/brightspace|d2l/.test(text)) return "Brightspace";
  if (/instructure|canvas/.test(text)) return "Canvas";
  if (/moodle|calendar\/export_execute\.php/.test(text)) return "Moodle";
  if (/blackboard|bbcswebdav|learn\/api/.test(text)) return "Blackboard";
  return null;
}

/** Text to compare: no accents, no case, words split by single spaces. */
export const plain = (text: string) =>
  ` ${text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/**
 * The course an event belongs to: the one whose platform name is one of its labels, else
 * the one whose name it says, the longest name first. Null when none, or two fit as well.
 */
export function courseOf(event: PlatformEvent, courses: Course[]): Course | null {
  const labels = event.labels.map(plain);
  const text = plain(`${event.labels.join("\n")}\n${event.text}`);
  let best: Course | null = null;
  let bestScore = 0;
  let tie = false;
  for (const course of courses) {
    const name = plain(course.title);
    const platform = course.platform?.trim() ? plain(course.platform) : null;
    let score = 0;
    if (platform && labels.includes(platform)) score = 3;
    else if (name.trim().length >= 3 && labels.includes(name)) score = 2;
    else if (name.trim().length >= 3 && text.includes(name)) score = 1;
    if (score === 0) continue;
    score += name.length / 10_000;
    if (score > bestScore) {
      best = course;
      bestScore = score;
      tie = false;
    } else if (score === bestScore) tie = true;
  }
  return tie ? null : best;
}

/** Events no course fits, by the label they would be asked about. */
export interface Unplaced {
  label: string;
  count: number;
  /** A few of their names, to recognise them by. */
  examples: string[];
}

export interface SyncResult {
  /** The courses that changed, by path. */
  courses: Map<string, Course>;
  added: number;
  moved: number;
  removed: number;
  /** Labels to ask about once: their events are left out until then. */
  unplaced: Unplaced[];
}

type Entry =
  | { kind: "deadline"; path: string; deadline: Deadline }
  | { kind: "item"; path: string; item: TrackerItem };

const dayAndTime = (on: Day, time: string | null) => `${on} ${time ?? ""}`;

/** Its change after a move to another day: still new when it was, and from the first day. */
function movedFrom(
  ref: CalendarRef,
  on: Day,
  time: string | null,
): CalendarChange | null {
  if (ref.change?.kind === "new") return ref.change;
  const from = ref.change?.kind === "moved" ? ref.change : { from: on, time };
  return { kind: "moved", from: from.from, time: from.time };
}

/**
 * The degree after a check of the platform's calendar. `today` decides what counts as
 * removed: an event that is gone from the calendar after its day has passed is left as it
 * is, since platforms drop past events.
 */
export function syncPlatform({
  years,
  courses,
  events,
  today,
  skip,
}: {
  years: Year[];
  courses: Course[];
  events: PlatformEvent[];
  today: Day;
  skip: string[];
}): SyncResult {
  const changed = new Map<string, Course>();
  const courseAt = (path: string) =>
    changed.get(path) ?? courses.find((course) => course.path === path)!;
  const put = (course: Course) => changed.set(course.path, course);
  const result: SyncResult = {
    courses: changed,
    added: 0,
    moved: 0,
    removed: 0,
    unplaced: [],
  };

  // What the degree has from the calendar already, by event id.
  const linked = new Map<string, Entry>();
  for (const course of courses) {
    for (const deadline of course.deadlines)
      if (deadline.calendar?.id)
        linked.set(deadline.calendar.id, {
          kind: "deadline",
          path: course.path,
          deadline,
        });
    for (const item of course.items)
      if (item.calendar?.id)
        linked.set(item.calendar.id, { kind: "item", path: course.path, item });
  }

  const skipped = new Set(skip.map(plain));
  const unplaced = new Map<string, Unplaced>();
  for (const event of events) {
    const known = linked.get(event.id);
    if (known) {
      // It stays in its course: only its day, time and room follow the platform.
      const course = courseAt(known.path);
      if (known.kind === "deadline") {
        const deadline = course.deadlines.find((one) => one.id === known.deadline.id);
        const ref = deadline?.calendar;
        if (!deadline || !ref) continue;
        const moved =
          dayAndTime(deadline.due, deadline.time) !== dayAndTime(event.on, event.time);
        if (!moved && ref.change?.kind !== "removed") continue;
        let change: CalendarChange | null = moved
          ? movedFrom(ref, deadline.due, deadline.time)
          : ref.change?.kind === "removed"
            ? null
            : ref.change;
        // Back where it was: nothing changed after all.
        if (
          change?.kind === "moved" &&
          dayAndTime(change.from, change.time) === dayAndTime(event.on, event.time)
        )
          change = null;
        if (moved && change?.kind === "moved") result.moved++;
        put({
          ...course,
          deadlines: course.deadlines.map((one) =>
            one === deadline
              ? {
                  ...one,
                  due: event.on,
                  time: event.time,
                  calendar: { id: ref.id, change },
                }
              : one,
          ),
        });
      } else {
        const item = course.items.find((one) => one.id === known.item.id);
        const ref = item?.calendar;
        if (!item || !ref) continue;
        const moved =
          dayAndTime(item.on, item.time) !== dayAndTime(event.on, event.time);
        const room = event.where && event.where !== item.where;
        if (!moved && !room && ref.change?.kind !== "removed") continue;
        let change: CalendarChange | null = moved
          ? movedFrom(ref, item.on, item.time)
          : ref.change?.kind === "removed"
            ? null
            : ref.change;
        if (
          change?.kind === "moved" &&
          dayAndTime(change.from, change.time) === dayAndTime(event.on, event.time)
        )
          change = null;
        if (moved && change?.kind === "moved") result.moved++;
        put({
          ...course,
          items: course.items.map((one) =>
            one === item
              ? {
                  ...one,
                  on: event.on,
                  time: event.time,
                  where: event.where || one.where,
                  calendar: { id: ref.id, change },
                }
              : one,
          ),
        });
      }
      continue;
    }

    // A new event: in the year of its day, in the course it names.
    const year = years.find((one) => event.on >= one.starts && event.on <= one.ends);
    if (!year) continue;
    const inYear = courses.filter((course) =>
      course.path.startsWith(`${year.folder}/`),
    );
    const found = courseOf(event, inYear);
    if (!found) {
      const label = event.labels[0] ?? "";
      if (!label || skipped.has(plain(label))) continue;
      const entry = unplaced.get(plain(label)) ?? { label, count: 0, examples: [] };
      entry.count++;
      if (entry.examples.length < 3 && !entry.examples.includes(event.title))
        entry.examples.push(event.title);
      unplaced.set(plain(label), entry);
      continue;
    }
    const course = courseAt(found.path);
    const same = (title: string) => plain(title) === plain(event.title);
    const ref = (change: CalendarChange | null): CalendarRef => ({
      id: event.id,
      change,
    });
    if (event.kind === "reading" || event.kind === "lecture") {
      // One the course has already, from an import: it is linked, not added again.
      const had = course.items.find(
        (one) =>
          !one.calendar?.id &&
          one.kind === event.kind &&
          one.on === event.on &&
          same(one.title),
      );
      if (had) {
        put({
          ...course,
          items: course.items.map((one) =>
            one === had ? { ...one, calendar: ref(null) } : one,
          ),
        });
        continue;
      }
      result.added++;
      put({
        ...course,
        items: [
          ...course.items,
          {
            id: event.title,
            title: event.title,
            kind: event.kind,
            on: event.on,
            time: event.time,
            progress: null,
            takes: null,
            where: event.where,
            recording: "",
            for: "",
            done: null,
            notes: "",
            otherLines: [],
            calendar: ref({ kind: "new" }),
          },
        ],
      });
    } else {
      const had = course.deadlines.find(
        (one) => !one.calendar?.id && one.due === event.on && same(one.title),
      );
      if (had) {
        put({
          ...course,
          deadlines: course.deadlines.map((one) =>
            one === had ? { ...one, calendar: ref(null) } : one,
          ),
        });
        continue;
      }
      result.added++;
      put({
        ...course,
        deadlines: [
          ...course.deadlines,
          {
            id: event.title,
            title: event.title,
            kind: event.kind,
            due: event.on,
            time: event.time,
            weight: "",
            status: "not-started",
            length: "",
            handIn: "",
            notes: "",
            steps: [],
            otherLines: [],
            otherPlanLines: [],
            calendar: ref({ kind: "new" }),
          },
        ],
      });
    }
  }

  // What the platform no longer has, from today on, is marked; nothing is deleted.
  const present = new Set(events.map((event) => event.id));
  for (const [id, entry] of linked) {
    if (present.has(id)) continue;
    const course = courseAt(entry.path);
    if (entry.kind === "deadline") {
      const deadline = course.deadlines.find((one) => one.calendar?.id === id);
      if (!deadline?.calendar || deadline.due < today) continue;
      if (deadline.calendar.change?.kind === "removed") continue;
      result.removed++;
      put({
        ...course,
        deadlines: course.deadlines.map((one) =>
          one === deadline
            ? { ...one, calendar: { id, change: { kind: "removed" } } }
            : one,
        ),
      });
    } else {
      const item = course.items.find((one) => one.calendar?.id === id);
      if (!item?.calendar || item.on < today) continue;
      if (item.calendar.change?.kind === "removed") continue;
      result.removed++;
      put({
        ...course,
        items: course.items.map((one) =>
          one === item
            ? { ...one, calendar: { id, change: { kind: "removed" } } }
            : one,
        ),
      });
    }
  }

  result.unplaced = [...unplaced.values()].sort((a, b) => b.count - a.count);
  return result;
}

/** Whether a change is still to be seen. */
export const unseen = (
  change: CalendarChange | null | undefined,
): change is CalendarChange => !!change && !(change.kind === "removed" && change.seen);

/**
 * A course with its changes seen: new and moved lose their mark, removed ones keep theirs,
 * as seen. Null when it had none.
 */
export function markSeen(course: Course): Course | null {
  const seen = (ref: CalendarRef | null | undefined) =>
    ref && unseen(ref.change)
      ? {
          id: ref.id,
          change:
            ref.change.kind === "removed"
              ? { kind: "removed" as const, seen: true }
              : null,
        }
      : ref;
  const changes =
    course.deadlines.some((one) => seen(one.calendar) !== one.calendar) ||
    course.items.some((one) => seen(one.calendar) !== one.calendar);
  if (!changes) return null;
  return {
    ...course,
    deadlines: course.deadlines.map((one) => ({
      ...one,
      calendar: seen(one.calendar),
    })),
    items: course.items.map((one) => ({ ...one, calendar: seen(one.calendar) })),
  };
}

/** How many deadlines and items the platform changed that aren't seen yet. */
export function unseenChanges(courses: Course[]) {
  const counts = { added: 0, moved: 0, removed: 0, deadlines: 0, items: 0 };
  for (const course of courses)
    for (const [list, entries] of [
      ["deadlines", course.deadlines],
      ["items", course.items],
    ] as const)
      for (const entry of entries) {
        const change = entry.calendar?.change;
        if (!unseen(change)) continue;
        counts[list]++;
        if (change.kind === "new") counts.added++;
        else if (change.kind === "moved") counts.moved++;
        else counts.removed++;
      }
  return counts;
}
