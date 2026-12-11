import { GraduationCap } from "lucide-react";
import { Chips, Section } from "@scholarkit/mobile";
import { cn } from "@scholarkit/editor/lib/cn";
import { t, tn } from "@scholarkit/i18n";
import { confidenceOf, standing, topicsFor } from "@/lib/audit";
import { courseColor, fromToday, ratingLabel, ratingTone } from "@/lib/labels";
import type { Course, Day, Deadline, Topic } from "@/lib/year";
import { basedOn, ConfidenceBars, TONE_TEXT } from "../AuditView";
import { PrimerMark } from "../PrimerMark";

/**
 * The audit on the phone (mock 5): chips for the course, a card with its next exam, how many
 * topics need work and Practice in Primer, then every topic with how sure you are of it. A tap opens
 * the topic, where you rate yourself.
 */
export function AuditPhone({
  courses,
  course,
  onCourse,
  exam,
  today,
  onSelect,
  onPractice,
  onAdd,
}: {
  courses: Course[];
  course: Course;
  onCourse: (path: string) => void;
  /** The course's next exam, if it has one. */
  exam: Deadline | null;
  today: Day;
  onSelect: (topic: Topic) => void;
  /** Practice the weakest topic in Primer, when there is one. */
  onPractice?: () => void;
  onAdd: () => void;
}) {
  const { covered } = topicsFor(course, exam);
  const counts = standing(covered);
  const toReview = counts.shaky + counts["getting-there"] + counts.unchecked;
  return (
    <div className="phone-scroll">
      {courses.length > 1 && (
        <Chips
          label={t("Courses")}
          chosen={course.path}
          onChoose={onCourse}
          chips={courses.map((one) => ({
            id: one.path,
            label: one.title,
            dot: courseColor(one.color),
          }))}
        />
      )}
      {course.topics.length === 0 ? (
        <div className="phone-empty">
          <p>
            {t(
              "Add the topics the exams of {course} ask about, then rate yourself or add scores to see where you stand.",
              { course: course.title },
            )}
          </p>
          <button type="button" className="phone-small mt-3" onClick={onAdd}>
            {t("Add topic")}
          </button>
        </div>
      ) : (
        <>
          <div className="phone-card phone-hero flex items-center gap-3.5">
            <div className="min-w-0 flex-1">
              {exam && (
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
                  <GraduationCap className="size-3.5 flex-none" aria-hidden />
                  <span className="truncate">
                    {t("{exam} {when}", {
                      exam: exam.title,
                      when: fromToday(exam.due, today),
                    })}
                  </span>
                </p>
              )}
              <p className="mt-1 text-[17px] font-semibold">
                {toReview === 0
                  ? t("Everything looks fairly sure")
                  : tn(toReview, "{count} topic to review", "{count} topics to review")}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("From your scores and how you rate yourself")}
              </p>
            </div>
            {onPractice && (
              <button
                type="button"
                className="phone-small phone-tinted"
                onClick={onPractice}
              >
                <PrimerMark className="size-4" />
                {t("Practice in Primer")}
              </button>
            )}
          </div>
          <Section title={t("Topics")}>
            {course.topics.map((topic) => {
              const confidence = confidenceOf(topic);
              return (
                <button
                  key={topic.id}
                  type="button"
                  className="phone-item"
                  onClick={() => onSelect(topic)}
                >
                  <span className="phone-item-text">
                    <span className="phone-item-title">{topic.title}</span>
                    <span className="phone-item-meta">
                      <span
                        className={cn(
                          "flex-none",
                          TONE_TEXT[ratingTone(confidence.rating)],
                        )}
                      >
                        {ratingLabel(confidence.rating)}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{basedOn(confidence)}</span>
                    </span>
                  </span>
                  <ConfidenceBars rating={confidence.rating} />
                </button>
              );
            })}
          </Section>
        </>
      )}
    </div>
  );
}
