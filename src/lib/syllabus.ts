import type { Syllabus } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import type {
  Course,
  Day,
  Deadline,
  DeadlineKind,
  ItemKind,
  Topic,
  TrackerItem,
} from "./year";

/**
 * The review of an import: what a syllabus or a calendar holds, as rows to tick before
 * anything is added to a course. What the course has already starts unticked, as does
 * anything without a day.
 */

export type ImportTab = "deadlines" | "readings" | "lectures" | "topics";
export const IMPORT_TABS: ImportTab[] = ["deadlines", "readings", "lectures", "topics"];

export interface ImportRow {
  /** Unique in the import. */
  key: string;
  tab: ImportTab;
  kind: DeadlineKind | ItemKind | "topic";
  title: string;
  /** Empty when the guide gives no day; a topic has none. */
  on: Day | "";
  time: string;
  /** The day is a guess. */
  unsure: boolean;
  /** How the guide says when: "Week 12, date to confirm". */
  when: string;
  /** A deadline's weight, as written. */
  weight: string;
  /** A reading's pages; 0 when the guide doesn't say. */
  pages: number;
  /** A reading's DOI or ISBN, when the guide gives one. */
  doi: string;
  isbn: string;
  /** Where a lecture is. */
  where: string;
  /** The lecture a topic was taught in. */
  lecture: string;
  /** The course has it already. */
  known: boolean;
  include: boolean;
}

/** What the person changed of a row: ticked or not, and its day. */
export interface RowChoice {
  include?: boolean;
  on?: Day;
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The rows of an import, measured against the course it goes into (none for a new one). */
export function importRows(
  syllabus: Syllabus,
  course: Course | null,
  choices: Record<string, RowChoice> = {},
): ImportRow[] {
  const blank = { weight: "", pages: 0, doi: "", isbn: "", where: "", lecture: "" };
  const rows: ImportRow[] = [
    ...syllabus.deadlines.map((entry, n) => ({
      ...blank,
      ...entry,
      key: `d${n}`,
      tab: "deadlines" as const,
      kind: entry.kind,
      known: !!course?.deadlines.some((deadline) => same(deadline.title, entry.title)),
    })),
    ...syllabus.readings.map((entry, n) => ({
      ...blank,
      ...entry,
      key: `r${n}`,
      tab: "readings" as const,
      kind: "reading" as const,
      known: !!course?.items.some(
        (item) => item.kind === "reading" && same(item.title, entry.title),
      ),
    })),
    ...syllabus.lectures.map((entry, n) => ({
      ...blank,
      ...entry,
      key: `l${n}`,
      tab: "lectures" as const,
      kind: "lecture" as const,
      known: !!course?.items.some(
        (item) =>
          item.kind === "lecture" &&
          same(item.title, entry.title) &&
          item.on === entry.on,
      ),
    })),
    ...syllabus.topics.map((entry, n) => ({
      ...blank,
      ...entry,
      on: "" as const,
      time: "",
      unsure: false,
      when: "",
      key: `t${n}`,
      tab: "topics" as const,
      kind: "topic" as const,
      known: !!course?.topics.some((topic) => same(topic.title, entry.title)),
    })),
  ].map((row) => ({ ...row, include: false }));
  return rows.map((row) => {
    const choice = choices[row.key] ?? {};
    const on = choice.on ?? row.on;
    const unsure = choice.on ? false : row.unsure;
    const dated = row.tab === "topics" || on !== "";
    return {
      ...row,
      on,
      unsure,
      include: dated && (choice.include ?? !row.known),
    };
  });
}

/** The rows a tab shows. */
export const rowsOf = (rows: ImportRow[], tab: ImportTab) =>
  rows.filter((row) => row.tab === tab);

/** The course with the ticked rows added. */
export function addRows(course: Course, rows: ImportRow[]): Course {
  const chosen = rows.filter((row) => row.include && (row.tab === "topics" || row.on));
  const deadlines: Deadline[] = chosen
    .filter((row) => row.tab === "deadlines")
    .map((row) => ({
      id: row.title,
      title: row.title,
      kind: row.kind as DeadlineKind,
      due: row.on,
      time: row.time || null,
      weight: row.weight,
      status: "not-started",
      length: "",
      handIn: "",
      notes:
        row.unsure && row.when
          ? t("The day is a guess: {when}.", { when: row.when })
          : "",
      steps: [],
      otherLines: [],
      otherPlanLines: [],
    }));
  const items: TrackerItem[] = chosen
    .filter((row) => row.tab === "readings" || row.tab === "lectures")
    .map((row) => ({
      id: row.title,
      title: row.title,
      kind: row.kind as ItemKind,
      on: row.on,
      time: row.time || null,
      progress: row.pages > 0 ? { done: 0, total: row.pages } : null,
      takes: null,
      where: row.where,
      recording: "",
      for: "",
      ...(row.doi.trim() ? { doi: row.doi.trim() } : {}),
      ...(row.isbn.trim() ? { isbn: row.isbn.trim() } : {}),
      done: null,
      notes:
        row.unsure && row.when
          ? t("The day is a guess: {when}.", { when: row.when })
          : "",
      otherLines: [],
    }));
  const topics: Topic[] = chosen
    .filter((row) => row.tab === "topics")
    .map((row) => ({
      id: row.title,
      title: row.title,
      lecture: row.lecture,
      for: "",
      covers: "",
      notes: "",
      checks: [],
      otherLines: [],
      otherCheckLines: [],
    }));
  return {
    ...course,
    deadlines: [...course.deadlines, ...deadlines],
    items: [...course.items, ...items],
    topics: [...course.topics, ...topics],
  };
}

/** How many rows are ticked. */
export const chosenCount = (rows: ImportRow[]) =>
  rows.filter((row) => row.include).length;
