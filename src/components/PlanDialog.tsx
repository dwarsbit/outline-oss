import { DateField } from "@scholarkit/editor/components/DateField";
import { useEffect, useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import type { SendTurn } from "@scholarkit/assistant";
import {
  moreAssistantOffer,
  useAccountPlan,
  useBuyCredits,
  useUpgrade,
} from "@scholarkit/account-menu";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t, tn } from "@scholarkit/i18n";
import { longDay } from "@/lib/labels";
import { draftPlan, planNeedsPlan, planUsedUp, planProblem } from "@/lib/plan";
import { isDay, type Course, type Day, type Deadline, type Step } from "@/lib/year";
import { planOffer } from "@/lib/upgrade-offers";
import { BOX } from "./Forms";

type Stage =
  | { kind: "writing" }
  | { kind: "failed"; problem: string; plans?: boolean; usedUp?: boolean }
  | { kind: "review"; steps: Array<Step & { include: boolean }> };

/**
 * Draft a work-back plan: the assistant suggests the steps towards a deadline, each with the
 * day it should be done by, and the person changes, unticks or keeps them before they are
 * added to the plan.
 */
export function PlanDialog({
  course,
  deadline,
  others,
  today,
  send,
  onPlans,
  onSave,
  onClose,
}: {
  course: Course;
  deadline: Deadline;
  /** The other deadlines of the year, so the plan keeps their days free. */
  others: Array<{ course: Course; deadline: Deadline }>;
  today: Day;
  /** Our model; none where there is no account, as in the demo. */
  send?: SendTurn;
  /** Opens the plans of the account, for Free; none without an account. */
  onPlans?: () => void;
  onSave: (steps: Step[]) => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>(() =>
    send
      ? { kind: "writing" }
      : {
          kind: "failed",
          problem: t("Sign in to your Scholarkit account to draft a plan."),
        },
  );
  const [attempt, setAttempt] = useState(0);

  // On Free, the upgrade dialog opens over the failed draft; See plans opens it again.
  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();
  const buyCredits = useBuyCredits();
  const seePlans = upgrade ? () => upgrade(planOffer()) : onPlans;
  useEffect(() => {
    if (stage.kind === "failed" && stage.plans) upgrade?.(planOffer());
  }, [stage, upgrade]);
  // As it was when the dialog opened: saving the plan doesn't draft another.
  const [asked] = useState(() => ({ course, deadline, others }));

  useEffect(() => {
    if (!send) return;
    const stop = new AbortController();
    draftPlan(
      send,
      asked.course,
      asked.deadline,
      today,
      currentLanguage(),
      asked.others,
      stop.signal,
    ).then(
      (steps) => {
        if (!stop.signal.aborted)
          setStage({
            kind: "review",
            steps: steps.map((step) => ({ ...step, include: true })),
          });
      },
      (error: unknown) => {
        if (!stop.signal.aborted)
          setStage({
            kind: "failed",
            problem: planProblem(error),
            plans: planNeedsPlan(error),
            usedUp: planUsedUp(error),
          });
      },
    );
    return () => stop.abort();
  }, [send, asked, today, attempt]);

  const chosen =
    stage.kind === "review" ? stage.steps.filter((step) => step.include) : [];
  const change = (index: number, next: Partial<Step & { include: boolean }>) =>
    setStage((current) =>
      current.kind === "review"
        ? {
            ...current,
            steps: current.steps.map((step, i) =>
              i === index ? { ...step, ...next } : step,
            ),
          }
        : current,
    );

  return (
    <Dialog
      title={t("Draft a plan for {deadline}", { deadline: deadline.title })}
      onClose={onClose}
    >
      <div className="plan-draft mt-3 text-[13px]">
        {stage.kind === "writing" && (
          <>
            <p
              className="flex items-center gap-2 py-6 text-muted-foreground"
              role="status"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {t("Working back from {day}…", { day: longDay(deadline.due) })}
            </p>
            <div className="flex justify-end">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Cancel")}
              </button>
            </div>
          </>
        )}

        {stage.kind === "failed" && (
          <>
            <p className="py-4" role="alert">
              {stage.problem}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Close")}
              </button>
              {stage.usedUp && buyCredits ? (
                <>
                  {accountPlan === "plus" && upgrade && (
                    <button
                      type="button"
                      className={BUTTON}
                      onClick={() => upgrade(moreAssistantOffer())}
                    >
                      {t("Upgrade to Pro")}
                    </button>
                  )}
                  <button type="button" className={PRIMARY_BUTTON} onClick={buyCredits}>
                    {t("Buy credits")}
                  </button>
                </>
              ) : stage.plans ? (
                seePlans && (
                  <button type="button" className={PRIMARY_BUTTON} onClick={seePlans}>
                    {t("See plans")}
                  </button>
                )
              ) : (
                send && (
                  <button
                    type="button"
                    className={PRIMARY_BUTTON}
                    onClick={() => {
                      setStage({ kind: "writing" });
                      setAttempt((n) => n + 1);
                    }}
                  >
                    {t("Try again")}
                  </button>
                )
              )}
            </div>
          </>
        )}

        {stage.kind === "review" && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (chosen.length === 0) return;
              onSave(
                chosen.map(({ text, by }) => ({
                  text: text.trim().replace(/\s+/g, " ").replace(/·/g, "-"),
                  by: by && isDay(by) ? by : null,
                  done: false,
                })),
              );
            }}
          >
            <p className="text-xs text-muted-foreground">
              {t("Change the steps or their days, and untick the ones you don't want.")}
            </p>
            <ul className="mt-2 space-y-1.5">
              {stage.steps.map((step, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap"
                >
                  <input
                    type="checkbox"
                    checked={step.include}
                    aria-label={step.text}
                    onChange={(event) =>
                      change(index, { include: event.target.checked })
                    }
                    className="size-4 flex-none accent-[var(--primary-fill)]"
                  />
                  <input
                    value={step.text}
                    maxLength={160}
                    aria-label={t("Step")}
                    onChange={(event) => change(index, { text: event.target.value })}
                    className={cn(
                      BOX,
                      "min-w-0 flex-1 basis-[calc(100%-1.5rem)] px-2.5 sm:basis-0",
                      !step.include && "text-muted-foreground line-through",
                    )}
                  />
                  <DateField
                    value={step.by ?? ""}
                    min={today}
                    max={deadline.due}
                    clearable
                    aria-label={t("Done by")}
                    onChange={(day) => change(index, { by: isDay(day) ? day : null })}
                    className={cn(BOX, "ml-6 w-[8.5rem] flex-none px-2 sm:ml-0")}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
              <p className="flex min-w-0 flex-1 items-start gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="mt-px size-3.5 flex-none" aria-hidden />
                {t("Drafted by the assistant. Nothing is added until you confirm.")}
              </p>
              <div className="ml-auto flex gap-2">
                <button type="button" className={BUTTON} onClick={onClose}>
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  className={PRIMARY_BUTTON}
                  disabled={chosen.length === 0}
                >
                  {tn(chosen.length, "Add {count} step", "Add {count} steps")}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}
