import { useState } from "react";
import { Chips, Field, Segmented, Sheet } from "@scholarkit/mobile";
import { t } from "@scholarkit/i18n";
import { courseColor, itemLabel, kindLabel } from "@/lib/labels";
import type { DeadlineDraft, ItemDraft } from "@/lib/use-degree";
import { isDay, KINDS, type Course, type Day, type DeadlineKind } from "@/lib/year";

export type AddWhat = "deadline" | "reading" | "exercise" | "lecture";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Quick add on the phone (mock 6): a sheet to add a deadline, reading, exercise or lecture in
 * a few taps. The open view picks what it starts on; the rest waits for the full dialog.
 */
export function QuickAdd({
  courses,
  course: startCourse,
  what: startWhat,
  day,
  onDeadline,
  onItem,
  onClose,
}: {
  courses: Course[];
  /** The course it starts on. */
  course: string;
  what: AddWhat;
  /** The day it starts on. */
  day: Day;
  onDeadline: (course: string, draft: DeadlineDraft) => void;
  onItem: (course: string, draft: ItemDraft) => void;
  onClose: () => void;
}) {
  const [what, setWhat] = useState<AddWhat>(startWhat);
  const [course, setCourse] = useState(startCourse);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DeadlineKind>("hand-in");
  const [on, setOn] = useState<string>(day);
  const [time, setTime] = useState(startWhat === "deadline" ? "23:59" : "");
  const [where, setWhere] = useState("");
  const [pages, setPages] = useState("");

  const total = Number(pages);
  const ready = title.trim() !== "" && isDay(on) && (time === "" || TIME.test(time));
  const add = () => {
    if (!ready) return;
    if (what === "deadline")
      onDeadline(course, {
        title: title.trim(),
        kind,
        due: on,
        time: time || null,
        weight: "",
        status: "not-started",
        length: "",
        handIn: "",
        notes: "",
        steps: [],
        otherLines: [],
        otherPlanLines: [],
      });
    else
      onItem(course, {
        title: title.trim(),
        kind: what,
        on,
        time: time || null,
        progress:
          what !== "lecture" && Number.isInteger(total) && total > 0
            ? { done: 0, total }
            : null,
        takes: null,
        where: what === "lecture" ? where.trim() : "",
        recording: "",
        for: "",
        done: null,
        notes: "",
        otherLines: [],
      });
  };

  const titles: Record<AddWhat, string> = {
    deadline: t("New deadline"),
    reading: t("New reading"),
    exercise: t("New exercise"),
    lecture: t("New lecture"),
  };
  return (
    <Sheet
      title={titles[what]}
      onClose={onClose}
      action={
        <button
          type="button"
          className="phone-link font-semibold"
          disabled={!ready}
          onClick={add}
        >
          {t("Add")}
        </button>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <Segmented
          label={t("What to add")}
          chosen={what}
          onChoose={(next) => {
            setWhat(next);
            if (next === "deadline" && time === "") setTime("23:59");
            if (next !== "deadline" && time === "23:59") setTime("");
          }}
          options={[
            { id: "deadline", label: t("Deadline") },
            { id: "reading", label: itemLabel("reading") },
            { id: "exercise", label: itemLabel("exercise") },
            { id: "lecture", label: itemLabel("lecture") },
          ]}
        />
        <Field label={t("Title")}>
          <input
            className="phone-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            enterKeyHint="done"
            autoFocus
          />
        </Field>
        {courses.length > 1 && (
          <div className="phone-field">
            <span className="phone-field-label">{t("Course")}</span>
            <div className="phone-wrap-chips">
              <Chips
                label={t("Course")}
                chosen={course}
                onChoose={setCourse}
                chips={courses.map((one) => ({
                  id: one.path,
                  label: one.title,
                  dot: courseColor(one.color),
                }))}
              />
            </div>
          </div>
        )}
        {what === "deadline" && (
          <div className="phone-field">
            <span className="phone-field-label">{t("Kind")}</span>
            <Segmented
              label={t("Kind")}
              chosen={kind}
              onChoose={setKind}
              options={KINDS.map((one) => ({ id: one, label: kindLabel(one) }))}
            />
          </div>
        )}
        <div className="phone-fields">
          <Field label={what === "deadline" ? t("Due") : t("Day")}>
            <input
              type="date"
              className="phone-input"
              value={on}
              onChange={(event) => setOn(event.target.value)}
            />
          </Field>
          <Field label={t("Time")} className="phone-field-narrow">
            <input
              type="time"
              className="phone-input"
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </Field>
        </div>
        {what === "lecture" && (
          <Field label={t("Room")}>
            <input
              className="phone-input"
              value={where}
              onChange={(event) => setWhere(event.target.value)}
            />
          </Field>
        )}
        {(what === "reading" || what === "exercise") && (
          <Field label={what === "reading" ? t("Pages") : t("Questions")}>
            <input
              className="phone-input"
              inputMode="numeric"
              value={pages}
              onChange={(event) => setPages(event.target.value.replace(/\D/g, ""))}
            />
          </Field>
        )}
      </form>
    </Sheet>
  );
}
