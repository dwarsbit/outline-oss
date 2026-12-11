import { Pencil, Plus, Target, Trash2, X } from "lucide-react";
import { BUTTON, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { t } from "@scholarkit/i18n";
import { checkValue, confidenceOf, ratingOf, type GapStep } from "@/lib/audit";
import {
  duration,
  lectureLabel,
  monthDay,
  ratingLabel,
  ratingTone,
} from "@/lib/labels";
import {
  RATINGS,
  type Check,
  type Course,
  type Day,
  type Deadline,
  type Rating,
  type Topic,
} from "@/lib/year";
import { TONE_FILL, TONE_TEXT } from "./AuditView";
import { CHIP, CHIP_ON } from "./DeadlinesView";
import { ITEM_ICONS } from "./ItemParts";
import { TopicNotes } from "./LectureNotes";
import { PrimerMark } from "./PrimerMark";

/** The tone of a check, from its value. */
const checkTone = (check: Check) =>
  ratingTone(check.rating ?? ratingOf(checkValue(check)));

/** The result of a check in words: "2 of 5", "Getting there". */
const resultOf = (check: Check) =>
  check.rating
    ? ratingLabel(check.rating)
    : t("{done} of {count}", {
        done: check.score?.done ?? 0,
        count: check.score?.total ?? 0,
      });

/** What a step of Close the gap says: "Re-read Field, chapter 8.3". */
export function gapText(step: GapStep): string {
  if (step.kind === "reading") return t("Re-read {name}", { name: step.source });
  if (step.kind === "exercise") return t("Redo {name}", { name: step.source });
  return t("Watch {name} again", { name: step.source });
}

/**
 * One topic, beside the audit: how sure you are of it now, its checks over time, where
 * it went wrong, and what closes the gap before the exam.
 */
export function TopicPanel({
  course,
  topic,
  exam,
  today,
  steps,
  planned,
  canPlan,
  onClose,
  onEdit,
  onRemove,
  onRate,
  onScore,
  onPractice,
  onPlan,
}: {
  course: Course;
  topic: Topic;
  /** The exam that covers it next, if any. */
  exam: Deadline | null;
  today: Day;
  steps: GapStep[];
  /** Whether the steps are in the tracker already. */
  planned: boolean;
  /** Whether there are days left to plan them on. */
  canPlan: boolean;
  onClose: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onRate: (rating: Rating) => void;
  onScore: () => void;
  /** Practice in Primer; none where the degree isn't in the account. */
  onPractice?: () => void;
  onPlan: () => void;
}) {
  const confidence = confidenceOf(topic);
  const tone = ratingTone(confidence.rating);
  const ratedToday = topic.checks.find(
    (check) => check.on === today && check.rating !== null,
  )?.rating;
  const wrong = [...topic.checks]
    .reverse()
    .filter(
      (check) =>
        check.note.trim() &&
        (check.score ? check.score.done < check.score.total : check.rating !== "solid"),
    )
    .slice(0, 4);
  const minutes = steps.reduce((sum, step) => sum + (step.takes ?? 0), 0);
  const shown = topic.checks.slice(-7);

  return (
    <aside
      aria-label={topic.title}
      className="deadline-panel flex min-h-0 flex-col overflow-y-auto border-l bg-card"
    >
      <div className="border-b px-5 pt-4 pb-4">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-2xs font-medium",
              confidence.rating
                ? cn(TONE_TEXT[tone], "bg-current/10")
                : "bg-muted text-muted-foreground",
            )}
          >
            {ratingLabel(confidence.rating)}
          </span>
          {topic.lecture && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-2xs font-medium text-muted-foreground">
              {lectureLabel(topic.lecture)}
            </span>
          )}
          <span className="flex-1" />
          <IconButton label={t("Edit topic")} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden />
          </IconButton>
          <IconButton label={t("Delete topic")} onClick={onRemove}>
            <Trash2 className="size-3.5" aria-hidden />
          </IconButton>
          <IconButton label={t("Close")} onClick={onClose}>
            <X className="size-4" aria-hidden />
          </IconButton>
        </div>
        <h2 className="mt-2.5 text-base font-semibold">{topic.title}</h2>
        {topic.covers && (
          <p className="mt-0.5 text-[13px] text-muted-foreground">{topic.covers}</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {t("How sure are you now?")}
        </p>
        <div
          role="group"
          aria-label={t("How sure are you now?")}
          className="mt-1.5 flex flex-wrap gap-1.5"
        >
          {RATINGS.map((rating) => (
            <button
              key={rating}
              type="button"
              aria-pressed={ratedToday === rating}
              className={cn(CHIP, ratedToday === rating && CHIP_ON)}
              onClick={() => onRate(rating)}
            >
              {ratingLabel(rating)}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className={cn(BUTTON, "inline-flex items-center gap-1.5")}
            onClick={onScore}
          >
            <Plus className="size-3.5" aria-hidden />
            {t("Add a score")}
          </button>
          {onPractice && (
            <button
              type="button"
              className={cn(BUTTON, "inline-flex items-center gap-1.5")}
              onClick={onPractice}
            >
              <PrimerMark className="size-3.5" />
              {t("Practice in Primer")}
            </button>
          )}
        </div>
      </div>

      <TopicNotes course={course} topic={topic} />

      <section className="border-b px-5 pt-4 pb-4">
        <h3 className="text-[13px] font-semibold">{t("Over time")}</h3>
        {shown.length === 0 && !exam ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Rate yourself or add a score to start.")}
          </p>
        ) : (
          <ol
            className="mt-3 flex items-end gap-2.5"
            aria-label={t("Checks, oldest first")}
          >
            {shown.map((check, n) => (
              <li
                key={n}
                className="flex w-14 flex-col items-center gap-1"
                title={`${monthDay(check.on)} · ${check.source} · ${resultOf(check)}`}
              >
                <span className="flex h-12 w-full items-end">
                  <span
                    className={cn("w-full rounded-[3px]", TONE_FILL[checkTone(check)])}
                    style={{
                      height: `${Math.max(18, Math.round(checkValue(check) * 100))}%`,
                    }}
                  />
                </span>
                <span className="w-full truncate text-center text-2xs text-muted-foreground">
                  {check.rating ? t("Self") : check.source}
                </span>
                <span className="sr-only">
                  {monthDay(check.on)}, {resultOf(check)}
                </span>
              </li>
            ))}
            {exam && (
              <li
                className="flex w-14 flex-col items-center gap-1"
                title={`${monthDay(exam.due)} · ${exam.title}`}
              >
                <span className="flex h-12 w-full items-end">
                  <span className="h-2 w-full rounded-[3px] border border-dashed" />
                </span>
                <span className="w-full truncate text-center text-2xs text-muted-foreground">
                  {exam.title}
                </span>
              </li>
            )}
          </ol>
        )}
      </section>

      {wrong.length > 0 && (
        <section className="border-b px-5 pt-4 pb-4">
          <h3 className="text-[13px] font-semibold">{t("Where it went wrong")}</h3>
          <ul className="mt-2 flex flex-col gap-2.5">
            {wrong.map((check, n) => (
              <li key={n} className="grid grid-cols-[auto_1fr] gap-x-3 text-[13px]">
                <span
                  className={cn(
                    "font-medium whitespace-nowrap",
                    TONE_TEXT[checkTone(check)],
                  )}
                >
                  {resultOf(check)}
                </span>
                <span className="min-w-0">
                  <span className="block">
                    {check.rating ? t("Your rating") : check.source}
                    <span className="text-muted-foreground">
                      {" "}
                      · {monthDay(check.on)}
                    </span>
                  </span>
                  <span className="block text-muted-foreground">{check.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="px-5 pt-4 pb-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold">{t("Close the gap")}</h3>
          {minutes > 0 && (
            <span className="text-xs text-muted-foreground">
              {t("about {time}", { time: duration(minutes) })}
            </span>
          )}
        </div>
        <ul className="mt-2 flex flex-col gap-1">
          {steps.map((step, n) => {
            const Icon = ITEM_ICONS[step.kind];
            return (
              <li key={n} className="flex min-h-8 items-center gap-2.5 text-[13px]">
                <span className="grid size-6 flex-none place-items-center rounded-md bg-muted text-muted-foreground">
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">{gapText(step)}</span>
              </li>
            );
          })}
          {onPractice && (
            <li>
              <button
                type="button"
                onClick={onPractice}
                className="flex min-h-8 w-full items-center gap-2.5 rounded-md text-left text-[13px] hover:text-tint-foreground"
              >
                <span className="grid size-6 flex-none place-items-center rounded-md bg-muted text-muted-foreground">
                  <Target className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">{t("Practice this topic")}</span>
                <span className="inline-flex flex-none items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground">
                  <PrimerMark className="size-3" />
                  {t("In Primer")}
                </span>
              </button>
            </li>
          )}
        </ul>
        {exam && steps.length > 0 && (
          <button
            type="button"
            disabled={planned || !canPlan}
            className={cn(PRIMARY_BUTTON, "mt-3")}
            onClick={onPlan}
          >
            {planned
              ? t("In the tracker")
              : t("Add to the tracker before {day}", { day: monthDay(exam.due) })}
          </button>
        )}
        {topic.notes && (
          <p className="mt-4 text-[13px] whitespace-pre-line text-muted-foreground">
            {topic.notes}
          </p>
        )}
      </section>
    </aside>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}
