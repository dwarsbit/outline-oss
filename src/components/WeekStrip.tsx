import { TriangleAlert } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, t } from "@scholarkit/i18n";
import { courseColor, kindLabel, shortDay } from "@/lib/labels";
import {
  busyWeeks,
  KINDS,
  weekOf,
  weeksIn,
  type DatedDeadline,
  type Day,
  type DeadlineKind,
  type Span,
} from "@/lib/year";

/** A deadline's mark on the strip: a diamond for an exam, a circle for a hand-in, a square for a presentation. */
export function KindMark({
  kind,
  color,
  className,
}: {
  kind: DeadlineKind;
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 flex-none",
        kind === "exam" && "size-2 rotate-45 rounded-[1px]",
        kind === "hand-in" && "rounded-full",
        kind === "presentation" && "rounded-[2px]",
        className,
      )}
      style={{ background: color }}
    />
  );
}

/**
 * A period or the whole year on one strip, a column a week: each deadline as a mark in
 * its course's color, this week lit, and busy weeks hatched with a line
 * under the strip that says why.
 */
export function WeekStrip({
  span,
  deadlines,
  today,
  selected,
  onSelect,
}: {
  /** The weeks to show: a period, or the whole year. */
  span: Span;
  deadlines: DatedDeadline[];
  today: Day;
  selected: string | null;
  onSelect: (entry: DatedDeadline) => void;
}) {
  const weeks = weeksIn(span);
  const now = today >= span.starts && today <= span.ends ? weekOf(span, today) : -1;
  const busy = busyWeeks(span, deadlines);
  const busyWeek = new Set(busy.flatMap((found) => found.weeks));
  const first =
    busy.find((found) => now < 0 || found.weeks[found.weeks.length - 1] >= now) ?? null;

  return (
    <div className="flex-none border-b px-5 pt-3 pb-2.5">
      <div className="overflow-x-auto pb-1">
        <ol
          aria-label={t("Weeks")}
          className="grid min-w-[560px] overflow-hidden rounded-md border"
          style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: weeks }, (_, index) => {
            const week = index + 1;
            const here = deadlines.filter(
              (entry) =>
                entry.deadline.due >= span.starts &&
                entry.deadline.due <= span.ends &&
                weekOf(span, entry.deadline.due) === week,
            );
            return (
              <li
                key={week}
                aria-label={t("Week {week}", { week })}
                aria-current={week === now ? "date" : undefined}
                className={cn(
                  "flex min-h-[52px] flex-col gap-1.5 border-l px-1 pt-1 pb-1.5 first:border-l-0",
                  week === now && "bg-tint-soft",
                  busyWeek.has(week) && "strip-busy",
                )}
              >
                <span
                  className={cn(
                    "text-2xs leading-none text-muted-foreground tabular-nums",
                    week === now && "font-semibold text-tint-foreground",
                  )}
                >
                  {week}
                </span>
                <span className="flex flex-wrap items-center justify-center gap-1">
                  {here.map((entry) => {
                    const done = entry.deadline.status === "handed-in";
                    const key = `${entry.course.path}#${entry.deadline.id}`;
                    return (
                      <button
                        key={key}
                        type="button"
                        title={`${entry.deadline.title}, ${entry.course.title}, ${shortDay(entry.deadline.due)}`}
                        aria-label={`${entry.deadline.title}, ${entry.course.title}, ${shortDay(entry.deadline.due)}`}
                        onClick={() => onSelect(entry)}
                        className={cn(
                          "grid size-4 place-items-center rounded-full outline-offset-1",
                          selected === key && "outline-2 outline-ring",
                          done && "opacity-35",
                        )}
                      >
                        <KindMark
                          kind={entry.deadline.kind}
                          color={courseColor(entry.course.color)}
                        />
                      </button>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {KINDS.map((kind) => (
          <span key={kind} className="inline-flex items-center gap-1.5">
            <KindMark kind={kind} color="var(--muted-foreground)" />
            {kindLabel(kind)}
          </span>
        ))}
        {first && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-warning">
            <TriangleAlert className="size-3.5 flex-none" aria-hidden />
            {first.weeks.length === 2
              ? t(
                  "Weeks {first} and {second} are busy: graded deadlines of {weights}",
                  {
                    first: first.weeks[0],
                    second: first.weeks[1],
                    weights: formatList(
                      first.deadlines.map((entry) => entry.deadline.weight),
                    ),
                  },
                )
              : t("Week {week} is busy: graded deadlines of {weights}", {
                  week: first.weeks[0],
                  weights: formatList(
                    first.deadlines.map((entry) => entry.deadline.weight),
                  ),
                })}
          </span>
        )}
      </div>
    </div>
  );
}
