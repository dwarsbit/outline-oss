import { GraduationCap, Info, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@scholarkit/editor/lib/cn";
import { formatList, t, tn } from "@scholarkit/i18n";
import {
  BARS,
  confidenceOf,
  covers,
  lectureRange,
  standing,
  topicsFor,
  type Confidence,
} from "@/lib/audit";
import { ago, fromToday, lectureLabel, ratingLabel, ratingTone } from "@/lib/labels";
import type { Course, Day, Deadline, Rating, Topic } from "@/lib/year";
import { PILL } from "./DeadlinesView";

/** The text color of a rating's tone. */
export const TONE_TEXT = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  muted: "text-muted-foreground",
} as const;

/** The fill of a rating's tone. */
export const TONE_FILL = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted",
} as const;

/** Four short bars, as many filled as the rating is sure. */
export function ConfidenceBars({ rating }: { rating: Rating | null }) {
  const filled = rating ? BARS[rating] : 0;
  const fill = TONE_FILL[ratingTone(rating)];
  return (
    <span className="flex flex-none gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn("h-1.5 w-4 rounded-full", n < filled ? fill : "bg-muted")}
        />
      ))}
    </span>
  );
}

/** The rating in words, in its tone, with the trend after it. */
export function ConfidenceLabel({ confidence }: { confidence: Confidence }) {
  const Trend =
    confidence.trend === "up"
      ? TrendingUp
      : confidence.trend === "down"
        ? TrendingDown
        : null;
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        TONE_TEXT[ratingTone(confidence.rating)],
      )}
    >
      <span className="truncate">{ratingLabel(confidence.rating)}</span>
      {Trend && (
        <Trend
          className="size-3.5 flex-none"
          aria-label={confidence.trend === "up" ? t("Going up") : t("Going down")}
        />
      )}
    </span>
  );
}

/** What the confidence rests on: "Problem set 3 · 2 of 5", "Self-rated", "No check yet". */
export function basedOn(confidence: Confidence): string {
  const last = confidence.last;
  if (!last) return t("No check yet");
  if (last.rating) return t("Self-rated");
  return t("{source} · {done} of {count}", {
    source: last.source,
    done: last.score?.done ?? 0,
    count: last.score?.total ?? 0,
  });
}

/**
 * The audit of a course: before its next exam, how it stands, then every topic with how
 * sure you are of it, what that rests on and when it was last checked.
 */
export function AuditView({
  course,
  exam,
  today,
  selected,
  onSelect,
}: {
  course: Course;
  /** The course's next exam, if it has one. */
  exam: Deadline | null;
  today: Day;
  selected: string | null;
  onSelect: (topic: Topic) => void;
}) {
  return (
    <div className="min-h-0 overflow-y-auto">
      {exam && <ExamBanner course={course} exam={exam} today={today} />}
      <div role="table" aria-label={t("Topics")} className="pt-2 text-[13px]">
        <div
          role="row"
          className="audit-row border-b pt-2 pb-1.5 text-xs font-medium text-muted-foreground"
        >
          <span role="columnheader">{t("Topic")}</span>
          <span role="columnheader" className="audit-wide">
            {t("Lecture")}
          </span>
          <span role="columnheader">{t("Confidence")}</span>
          <span role="columnheader" className="audit-wide">
            {t("Based on")}
          </span>
          <span role="columnheader" className="audit-wide">
            {t("Last checked")}
          </span>
        </div>
        {course.topics.map((topic) => (
          <TopicRow
            key={topic.id}
            topic={topic}
            exam={exam}
            today={today}
            selected={selected === topic.id}
            onSelect={() => onSelect(topic)}
          />
        ))}
      </div>
      <p className="flex items-start gap-2 px-5 pt-3.5 pb-8 text-xs text-muted-foreground">
        <Info className="mt-px size-3.5 flex-none" aria-hidden />
        {t(
          "Confidence comes from your problem sets, quizzes and how you rate yourself: the last three checks, the newest counting most.",
        )}
      </p>
    </div>
  );
}

function TopicRow({
  topic,
  exam,
  today,
  selected,
  onSelect,
}: {
  topic: Topic;
  exam: Deadline | null;
  today: Day;
  selected: boolean;
  onSelect: () => void;
}) {
  const confidence = confidenceOf(topic);
  const outside = exam !== null && !covers(exam, topic);
  const lecture = lectureLabel(topic.lecture);
  return (
    <div
      role="row"
      tabIndex={0}
      aria-selected={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "audit-row min-h-11 cursor-pointer border-b py-2 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
        selected && "bg-tint-soft hover:bg-tint-soft",
      )}
    >
      <span role="cell" className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("truncate", selected && "font-semibold")}>
            {topic.title}
          </span>
          {outside && (
            <span className={cn(PILL, "flex-none bg-muted text-muted-foreground")}>
              {t("Not in {exam}", { exam: exam.title })}
            </span>
          )}
        </span>
        <span className="audit-narrow truncate text-xs text-muted-foreground">
          {[lecture, basedOn(confidence)].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span role="cell" className="audit-wide truncate text-muted-foreground">
        {lecture}
      </span>
      <span role="cell" className="flex min-w-0 items-center gap-2.5">
        <ConfidenceBars rating={confidence.rating} />
        <ConfidenceLabel confidence={confidence} />
      </span>
      <span role="cell" className="audit-wide truncate text-muted-foreground">
        {basedOn(confidence)}
      </span>
      <span role="cell" className="audit-wide truncate text-muted-foreground">
        {confidence.last ? ago(confidence.last.on, today) : t("Never")}
      </span>
    </div>
  );
}

/** Before the exam: when it is, what it covers and how those topics stand. */
function ExamBanner({
  course,
  exam,
  today,
}: {
  course: Course;
  exam: Deadline;
  today: Day;
}) {
  const { covered } = topicsFor(course, exam);
  const range = lectureRange(covered);
  const counts = standing(covered);
  const when = t("{exam} {when}", {
    exam: exam.title,
    when: fromToday(exam.due, today),
  });
  const what = range
    ? range.from === range.to
      ? t("covers lecture {number}.", { number: range.from })
      : t("covers lectures {from} to {to}.", range)
    : tn(covered.length, "covers {count} topic.", "covers {count} topics.");
  const weak = [
    ...(counts.shaky > 0
      ? [tn(counts.shaky, "{count} is shaky", "{count} are shaky")]
      : []),
    ...(counts["getting-there"] > 0
      ? [
          tn(
            counts["getting-there"],
            "{count} is getting there",
            "{count} are getting there",
          ),
        ]
      : []),
    ...(counts.unchecked > 0
      ? [
          tn(
            counts.unchecked,
            "{count} hasn't been checked",
            "{count} haven't been checked",
          ),
        ]
      : []),
  ];
  const how =
    covered.length === 0
      ? t("Add the topics it asks about to see how sure you are of each.")
      : weak.length === 0
        ? tn(
            covered.length,
            "Its topic is fairly sure or better.",
            "All {count} topics are fairly sure or better.",
          )
        : tn(
            covered.length,
            "Of its {count} topic, {list}.",
            "Of its {count} topics, {list}.",
            {
              list: formatList(weak),
            },
          );
  return (
    <div className="px-5 pt-4">
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border bg-background px-4 py-3 text-[13px]"
      >
        <GraduationCap
          className="mt-0.5 size-4 flex-none text-tint-foreground"
          aria-hidden
        />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">{when}</span> {what} {how}
        </p>
      </div>
    </div>
  );
}
