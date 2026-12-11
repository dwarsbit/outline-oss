import { useEffect, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Section } from "@scholarkit/mobile";
import { formatDate, t, tn } from "@scholarkit/i18n";
import { courseColor, kindLabel, monthDay, weekday } from "@/lib/labels";
import {
  addDays,
  busyWeeks,
  dateOf,
  mondayOf,
  weekOf,
  weeksIn,
  type DatedDeadline,
  type Day,
  type Span,
} from "@/lib/year";
import { KIND_ICONS, keyOf } from "../DeadlinesView";
import { CalendarMark, MovedFrom } from "../Platform";
import { TemplateMark } from "../AddTemplate";
import { Meta } from "./PhoneItem";

/**
 * Deadlines on the phone (mock 3): the weeks of the period on a strip, then the deadlines by
 * week, a busy week marked as one. Handed-in ones wait behind a button. A tap opens one.
 */
export function DeadlinesPhone({
  span,
  all,
  today,
  banner,
  onSelect,
}: {
  /** The weeks the strip shows: a period, or the whole year. */
  span: Span;
  all: DatedDeadline[];
  today: Day;
  /** What the learning platform changed. */
  banner?: React.ReactNode;
  onSelect: (entry: DatedDeadline) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const thisMonday = mondayOf(today);
  const busy = busyWeeks(span, all);
  const open = all.filter((entry) => entry.deadline.status !== "handed-in");
  const done = all.filter((entry) => entry.deadline.status === "handed-in");
  const overdue = open.filter((entry) => entry.deadline.due < today);

  // The coming deadlines by the Monday of their week.
  const weeks = new Map<Day, DatedDeadline[]>();
  for (const entry of open) {
    if (entry.deadline.due < today) continue;
    const monday = mondayOf(entry.deadline.due);
    weeks.set(monday, [...(weeks.get(monday) ?? []), entry]);
  }
  const inSpan = (day: Day) => day >= span.starts && day <= span.ends;
  const weekTitle = (monday: Day) =>
    monday === thisMonday
      ? t("This week")
      : monday === addDays(thisMonday, 7)
        ? t("Next week")
        : inSpan(addDays(monday, 3))
          ? t("Week {week}", { week: weekOf(span, addDays(monday, 3)) })
          : t("Week of {day}", { day: monthDay(monday) });
  const busyPill = (monday: Day) => {
    if (!inSpan(addDays(monday, 3))) return null;
    const week = weekOf(span, addDays(monday, 3));
    const found = busy.find((one) => one.weeks.includes(week));
    if (!found) return null;
    return (
      <span className="phone-pill" data-tone="warn">
        <TriangleAlert aria-hidden />
        {tn(
          found.deadlines.length,
          "Busy week: {count} deadline",
          "Busy week: {count} deadlines",
        )}
      </span>
    );
  };

  const row = (entry: DatedDeadline) => (
    <DeadlineRow
      key={keyOf(entry)}
      entry={entry}
      today={today}
      onOpen={() => onSelect(entry)}
    />
  );

  return (
    <div className="phone-scroll">
      <Strip span={span} all={all} today={today} busy={busy} />
      {banner && <div className="mx-4 mt-3">{banner}</div>}
      {overdue.length > 0 && <Section title={t("Overdue")}>{overdue.map(row)}</Section>}
      {[...weeks].map(([monday, entries]) => (
        <Section key={monday} title={weekTitle(monday)} end={busyPill(monday)}>
          {entries.map(row)}
        </Section>
      ))}
      {open.length === 0 && (
        <p className="phone-empty">{t("No deadlines coming up.")}</p>
      )}
      {done.length > 0 &&
        (showDone ? (
          <Section title={t("Handed in")}>{done.map(row)}</Section>
        ) : (
          <div className="mt-5 text-center">
            <button
              type="button"
              className="phone-link"
              onClick={() => setShowDone(true)}
            >
              {tn(done.length, "Show {count} handed in", "Show {count} handed in")}
            </button>
          </div>
        ))}
    </div>
  );
}

/** The weeks of the period, a column each with a mark per deadline. */
function Strip({
  span,
  all,
  today,
  busy,
}: {
  span: Span;
  all: DatedDeadline[];
  today: Day;
  busy: ReturnType<typeof busyWeeks>;
}) {
  const count = weeksIn(span);
  const now = today >= span.starts && today <= span.ends ? weekOf(span, today) : -1;
  const busyWeek = new Set(busy.flatMap((found) => found.weeks));
  const strip = useRef<HTMLOListElement>(null);
  // This week in the middle, with the weeks before and after it on either side.
  useEffect(() => {
    const list = strip.current;
    const current = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !current) return;
    list.scrollLeft =
      current.offsetLeft -
      list.offsetLeft -
      list.clientWidth / 2 +
      current.clientWidth / 2;
  }, [span.starts, now]);
  return (
    <ol ref={strip} className="phone-strip" aria-label={t("Weeks")}>
      {Array.from({ length: count }, (_, index) => {
        const week = index + 1;
        const here = all.filter(
          (entry) =>
            entry.deadline.due >= span.starts &&
            entry.deadline.due <= span.ends &&
            weekOf(span, entry.deadline.due) === week,
        );
        return (
          <li
            key={week}
            className="phone-week"
            aria-current={week === now ? "date" : undefined}
            data-busy={busyWeek.has(week) ? "" : undefined}
            aria-label={tn(
              here.length,
              "Week {week}: {count} deadline",
              "Week {week}: {count} deadlines",
              { week },
            )}
          >
            <span className="phone-week-bar" aria-hidden>
              {here.slice(0, 5).map((entry) => (
                <i
                  key={keyOf(entry)}
                  data-done={entry.deadline.status === "handed-in" ? "" : undefined}
                  style={{ background: courseColor(entry.course.color) }}
                />
              ))}
            </span>
            <span aria-hidden>{week}</span>
          </li>
        );
      })}
    </ol>
  );
}

function DeadlineRow({
  entry,
  today,
  onOpen,
}: {
  entry: DatedDeadline;
  today: Day;
  onOpen: () => void;
}) {
  const { course, deadline } = entry;
  const Icon = KIND_ICONS[deadline.kind];
  const handedIn = deadline.status === "handed-in";
  const soon = !handedIn && deadline.due <= addDays(today, 1);
  const when =
    deadline.due === today
      ? t("Today")
      : deadline.due === addDays(today, 1)
        ? t("Tomorrow")
        : t("{weekday} {day}", {
            weekday: weekday(deadline.due),
            day: formatDate(dateOf(deadline.due), {
              day: "numeric",
              ...(deadline.due < today || deadline.due > addDays(today, 27)
                ? { month: "short" }
                : {}),
            }),
          });
  return (
    <button
      type="button"
      className="phone-item"
      data-done={handedIn ? "" : undefined}
      onClick={onOpen}
    >
      <span className="phone-kind">
        <Icon aria-hidden />
      </span>
      <span className="phone-item-text">
        <span className="phone-item-title">{deadline.title}</span>
        <Meta color={courseColor(course.color)}>
          {[course.title, kindLabel(deadline.kind), deadline.weight]
            .filter(Boolean)
            .join(" · ")}
        </Meta>
      </span>
      <CalendarMark calendar={deadline.calendar} />
      <TemplateMark template={deadline.template} />
      <span className="phone-when" data-soon={soon ? "" : undefined}>
        <MovedFrom calendar={deadline.calendar} template={deadline.template} />
        {when}
      </span>
    </button>
  );
}
