import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  BookPlus,
  Check as CheckIcon,
  FileText,
  LoaderCircle,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type { OutlineQuizSourceState } from "@scholarkit/contracts";
import {
  moreAssistantOffer,
  useAccountPlan,
  useUpgrade,
} from "@scholarkit/account-menu";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t } from "@scholarkit/i18n";
import { lectureOf } from "@/lib/audit";
import { openInBinder } from "@/lib/binder-links";
import { useDocumentSource } from "@/lib/documents";
import {
  MOST_PICKED,
  QUIZ_LENGTH,
  fromLabel,
  quizCandidates,
  quizCheck,
  quizNeedsPlan,
  quizUsedUp,
  quizProblem,
  quizQuestions,
  quizTopic,
  sourceLine,
  type QuizCandidate,
  type QuizQuestion,
  type QuizServer,
} from "@/lib/quiz";
import type { Check, Course, Day, Topic, TrackerItem } from "@/lib/year";
import { quizOffer } from "@/lib/upgrade-offers";
import { TakeNotesButton } from "./LectureNotes";

/** A quiz as it was written: its questions, and the sources their `from` counts in. */
interface Quiz {
  questions: QuizQuestion[];
  sources: QuizCandidate[];
  /** False when the material had too little on the topic and the topic alone was used. */
  fromMaterial: boolean;
}

type Stage =
  | { kind: "looking" }
  | { kind: "picking"; states: Map<string, OutlineQuizSourceState>; picked: string[] }
  | { kind: "writing"; sources: QuizCandidate[] }
  | {
      kind: "failed";
      problem: string;
      retry: (() => void) | null;
      plans?: boolean;
      usedUp?: boolean;
    }
  | { kind: "asking"; quiz: Quiz; at: number; answers: number[] }
  | { kind: "done"; quiz: Quiz; answers: number[] };

/**
 * Quiz me on a topic: pick the lecture notes and readings to quiz from (our pick ticked),
 * the server writes a few questions from them, one comes at a time with why the answer is
 * right and the passage it comes from, and the score is saved as a check of the topic.
 */
export function QuizDialog({
  course,
  topic,
  today,
  server,
  onAddReadings,
  onPlans,
  onSave,
  onClose,
}: {
  course: Course;
  topic: Topic;
  today: Day;
  /** Our server; none where there is no account, as in the demo. */
  server?: QuizServer;
  /** Adds the course's readings to Binder; none when there are none to add, or no account. */
  onAddReadings?: () => void;
  /** Opens the plans of the account, for Free; none without an account. */
  onPlans?: () => void;
  onSave: (check: Check) => void;
  onClose: () => void;
}) {
  // The topic as it was when the quiz opened: a check it adds doesn't start again.
  const [asked] = useState(() => ({ course, topic }));
  const candidates = useMemo(() => quizCandidates(asked.course, asked.topic), [asked]);
  const lecture = lectureOf(asked.course, asked.topic)?.item ?? null;
  const [stage, setStage] = useState<Stage>(() =>
    !server
      ? {
          kind: "failed",
          problem: t("Sign in to your Scholarkit account to use Quiz me."),
          retry: null,
        }
      : candidates.length === 0
        ? { kind: "picking", states: new Map(), picked: [] }
        : { kind: "looking" },
  );
  const [attempt, setAttempt] = useState(0);
  const [writing, setWriting] = useState<QuizCandidate[] | null>(null);

  // On Free, the upgrade dialog opens over the failed step; See plans opens it again.
  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();
  const seePlans = upgrade ? () => upgrade(quizOffer()) : onPlans;
  useEffect(() => {
    if (stage.kind === "failed" && stage.plans) upgrade?.(quizOffer());
  }, [stage, upgrade]);

  // What each source has on the topic.
  useEffect(() => {
    if (!server || candidates.length === 0 || writing) return;
    let current = true;
    server
      .quizSources({
        topic: quizTopic(asked.course, asked.topic),
        sources: candidates.map((one) => one.source),
      })
      .then(
        (answer) => {
          if (!current) return;
          const states = new Map(
            candidates.map((one, n) => [one.key, answer.sources[n]] as const),
          );
          setStage({
            kind: "picking",
            states,
            picked: candidates
              .filter((one) => one.picked && states.get(one.key)?.state === "ready")
              .slice(0, MOST_PICKED)
              .map((one) => one.key),
          });
        },
        (error: unknown) => {
          if (current)
            setStage({
              kind: "failed",
              problem: quizProblem(error),
              plans: quizNeedsPlan(error),
              usedUp: quizUsedUp(error),
              retry: () => {
                setStage({ kind: "looking" });
                setAttempt((n) => n + 1);
              },
            });
        },
      );
    return () => {
      current = false;
    };
  }, [server, asked, candidates, attempt, writing]);

  // The quiz, from the sources picked.
  useEffect(() => {
    if (!server || !writing) return;
    let current = true;
    server
      .quiz({
        topic: quizTopic(asked.course, asked.topic),
        language: currentLanguage(),
        sources: writing.map((one) => one.source),
      })
      .then(
        (answer) => {
          if (current)
            setStage({
              kind: "asking",
              quiz: {
                questions: quizQuestions(answer),
                sources: writing,
                fromMaterial: answer.fromMaterial,
              },
              at: 0,
              answers: [],
            });
        },
        (error: unknown) => {
          if (current)
            setStage({
              kind: "failed",
              problem: quizProblem(error),
              plans: quizNeedsPlan(error),
              usedUp: quizUsedUp(error),
              retry: () => {
                setStage({ kind: "writing", sources: writing });
                setAttempt((n) => n + 1);
              },
            });
        },
      );
    return () => {
      current = false;
    };
  }, [server, asked, writing, attempt]);

  const write = (sources: QuizCandidate[]) => {
    setStage({ kind: "writing", sources });
    setWriting(sources);
  };

  const finish = (quiz: Quiz, answers: number[]) => {
    onSave(quizCheck(quiz.questions, answers, today));
    setStage({ kind: "done", quiz, answers });
  };

  return (
    <Dialog title={t("Quiz me: {topic}", { topic: topic.title })} onClose={onClose}>
      <div className="quiz mt-3 text-[13px]">
        {(stage.kind === "looking" || stage.kind === "writing") && (
          <>
            <p
              className="flex items-center gap-2 py-6 text-muted-foreground"
              role="status"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {stage.kind === "looking"
                ? t("Looking at your notes and readings…")
                : stage.sources.length > 0
                  ? t("Writing {count} questions from what you picked…", {
                      count: QUIZ_LENGTH,
                    })
                  : t("Writing {count} questions on {topic}…", {
                      count: QUIZ_LENGTH,
                      topic: topic.title,
                    })}
            </p>
            <div className="flex justify-end">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Cancel")}
              </button>
            </div>
          </>
        )}

        {stage.kind === "picking" &&
          (candidates.length === 0 ? (
            <NothingToRead
              course={asked.course}
              lecture={lecture}
              onAddReadings={onAddReadings}
              onWrite={() => write([])}
              onClose={onClose}
            />
          ) : (
            <Pick
              candidates={candidates}
              states={stage.states}
              picked={stage.picked}
              topic={asked.topic}
              onPick={(picked) => setStage({ ...stage, picked })}
              onWrite={() =>
                write(candidates.filter((one) => stage.picked.includes(one.key)))
              }
              onClose={onClose}
            />
          ))}

        {stage.kind === "failed" && (
          <>
            <p className="py-4" role="alert">
              {stage.problem}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Close")}
              </button>
              {stage.usedUp && accountPlan === "plus"
                ? upgrade && (
                    <button
                      type="button"
                      className={PRIMARY_BUTTON}
                      onClick={() => upgrade(moreAssistantOffer())}
                    >
                      {t("Get more with Pro")}
                    </button>
                  )
                : stage.plans
                  ? seePlans && (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON}
                        onClick={seePlans}
                      >
                        {t("See plans")}
                      </button>
                    )
                  : stage.retry && (
                      <button
                        type="button"
                        className={PRIMARY_BUTTON}
                        onClick={stage.retry}
                      >
                        {t("Try again")}
                      </button>
                    )}
            </div>
          </>
        )}

        {stage.kind === "asking" && (
          <>
            {stage.at === 0 &&
              !stage.quiz.fromMaterial &&
              stage.quiz.sources.length > 0 && (
                <p className="mb-3 rounded-md bg-muted px-3 py-2 text-muted-foreground">
                  {t(
                    "What you picked has too little on this topic, so these questions come from the topic's name and what it covers.",
                  )}
                </p>
              )}
            <Question
              key={stage.at}
              question={stage.quiz.questions[stage.at]}
              sources={stage.quiz.sources}
              number={stage.at + 1}
              count={stage.quiz.questions.length}
              last={stage.at === stage.quiz.questions.length - 1}
              onNext={(answer) => {
                const answers = [...stage.answers, answer];
                if (stage.at === stage.quiz.questions.length - 1)
                  finish(stage.quiz, answers);
                else setStage({ ...stage, at: stage.at + 1, answers });
              }}
            />
          </>
        )}

        {stage.kind === "done" && (
          <Result
            quiz={stage.quiz}
            answers={stage.answers}
            topic={topic}
            onClose={onClose}
          />
        )}
      </div>
    </Dialog>
  );
}

/** The sources to quiz from, our pick ticked; those without text on the topic can't be. */
function Pick({
  candidates,
  states,
  picked,
  topic,
  onPick,
  onWrite,
  onClose,
}: {
  candidates: QuizCandidate[];
  states: Map<string, OutlineQuizSourceState>;
  picked: string[];
  topic: Topic;
  onPick: (picked: string[]) => void;
  onWrite: () => void;
  onClose: () => void;
}) {
  const ready = candidates.filter((one) => states.get(one.key)?.state === "ready");
  const full = picked.length >= MOST_PICKED;
  return (
    <div>
      <p className="text-muted-foreground">
        {ready.length > 0
          ? t("Questions come from what you pick. We picked what fits this topic.")
          : t(
              "None of these has text on this topic yet, so the questions will come from the topic's name and what it covers.",
            )}
      </p>
      <ul className="mt-3 flex flex-col gap-1.5">
        {candidates.map((candidate) => {
          const state = states.get(candidate.key);
          const usable = state?.state === "ready";
          const on = picked.includes(candidate.key);
          const Icon = candidate.kind === "notes" ? FileText : BookOpen;
          return (
            <li key={candidate.key}>
              <label
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2",
                  usable ? "cursor-pointer hover:bg-muted/50" : "opacity-60",
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!usable || (!on && full)}
                  onChange={(event) =>
                    onPick(
                      event.target.checked
                        ? [...picked, candidate.key]
                        : picked.filter((key) => key !== candidate.key),
                    )
                  }
                  className="size-4 flex-none accent-[var(--primary-fill)]"
                />
                <span className="flex size-7 flex-none items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{candidate.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {sourceLine(candidate, state, topic)}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <Target className="size-3.5 flex-none" aria-hidden />
        {t("What the topic covers and where it went wrong before always count.")}
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button type="button" className={PRIMARY_BUTTON} onClick={onWrite}>
          {picked.length > 0
            ? t("Write {count} questions", { count: QUIZ_LENGTH })
            : t("Write {count} questions anyway", { count: QUIZ_LENGTH })}
        </button>
      </div>
    </div>
  );
}

/** A topic with no notes page and no readings in Binder: how to add them, or quiz anyway. */
function NothingToRead({
  course,
  lecture,
  onAddReadings,
  onWrite,
  onClose,
}: {
  course: Course;
  lecture: TrackerItem | null;
  onAddReadings?: () => void;
  onWrite: () => void;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="rounded-lg bg-muted px-4 py-3">
        <p className="font-medium">{t("No notes or readings for this topic yet")}</p>
        <p className="mt-1 text-muted-foreground">
          {lecture
            ? t(
                "The questions will come from the topic's name and what it covers. For questions on what your course taught, take notes on {lecture} or add its readings to Binder.",
                { lecture: lecture.title },
              )
            : t(
                "The questions will come from the topic's name and what it covers. For questions on what your course taught, take notes on its lecture or add its readings to Binder.",
              )}
        </p>
        {(lecture || onAddReadings) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {lecture && <TakeNotesButton course={course} lecture={lecture} />}
            {onAddReadings && (
              <button
                type="button"
                className={cn(BUTTON, "inline-flex items-center gap-1.5")}
                onClick={onAddReadings}
              >
                <BookPlus className="size-3.5" aria-hidden />
                {t("Add readings to Binder")}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button type="button" className={PRIMARY_BUTTON} onClick={onWrite}>
          {t("Write {count} questions anyway", { count: QUIZ_LENGTH })}
        </button>
      </div>
    </div>
  );
}

/** Opens where a question comes from: the notes page in Cursive, or the reading in Binder. */
function useOpenSource() {
  const documents = useDocumentSource();
  return (source: QuizCandidate) => {
    if (source.kind === "reading") openInBinder(source.binder);
    else documents?.openPage(source.source.project, source.source.path ?? "");
  };
}

function Question({
  question,
  sources,
  number,
  count,
  last,
  onNext,
}: {
  question: QuizQuestion;
  sources: QuizCandidate[];
  number: number;
  count: number;
  last: boolean;
  onNext: (answer: number) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const open = useOpenSource();
  const answered = picked !== null;
  const from = question.from ?? null;
  const source = from ? sources[from.source] : undefined;
  return (
    <div>
      <p className="text-xs text-muted-foreground">
        {t("Question {number} of {count}", { number, count })}
      </p>
      <p className="mt-1 font-medium">{question.question}</p>
      <div
        role="radiogroup"
        aria-label={question.question}
        className="mt-3 flex flex-col gap-1.5"
      >
        {question.choices.map((choice, index) => {
          const right = answered && index === question.answer;
          const wrong = answered && index === picked && index !== question.answer;
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={picked === index}
              disabled={answered}
              onClick={() => setPicked(index)}
              className={cn(
                "flex min-h-9 items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-left",
                !answered && "hover:bg-muted",
                right && "border-success bg-success/10",
                wrong && "border-destructive bg-destructive/10",
              )}
            >
              <span className="min-w-0 flex-1">{choice}</span>
              {right && (
                <CheckIcon
                  className="size-4 flex-none text-success"
                  aria-label={t("Right")}
                />
              )}
              {wrong && (
                <X
                  className="size-4 flex-none text-destructive"
                  aria-label={t("Wrong")}
                />
              )}
            </button>
          );
        })}
      </div>
      {answered && question.why && (
        <p className="mt-3 text-muted-foreground" role="status">
          {picked === question.answer ? t("Right.") : t("Not quite.")} {question.why}
        </p>
      )}
      {answered && from && source && (
        <figure className="mt-3 rounded-r-md border-l-2 border-[var(--tint)] bg-[var(--tint-soft)] px-3 py-2">
          <figcaption className="flex items-center gap-1.5 text-xs text-[var(--tint-foreground)]">
            {source.kind === "notes" ? (
              <FileText className="size-3.5 flex-none" aria-hidden />
            ) : (
              <BookOpen className="size-3.5 flex-none" aria-hidden />
            )}
            <span className="min-w-0 flex-1 truncate">
              {source.kind === "notes"
                ? t("From your notes on {lecture}", { lecture: source.lecture })
                : t("From {source}", { source: fromLabel(source.title, from.page) })}
            </span>
            <button
              type="button"
              className="inline-flex flex-none items-center gap-0.5 underline-offset-2 hover:underline"
              onClick={() => open(source)}
            >
              {source.kind === "notes" ? t("Open in Cursive") : t("Open in Binder")}
              <ArrowUpRight className="size-3" aria-hidden />
            </button>
          </figcaption>
          <blockquote className="mt-1 italic">“{from.quote}”</blockquote>
        </figure>
      )}
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={!answered}
          onClick={() => picked !== null && onNext(picked)}
        >
          {last ? t("See how it went") : t("Next question")}
        </button>
      </div>
    </div>
  );
}

function Result({
  quiz,
  answers,
  topic,
  onClose,
}: {
  quiz: Quiz;
  answers: number[];
  topic: Topic;
  onClose: () => void;
}) {
  const open = useOpenSource();
  const { questions } = quiz;
  const right = questions.filter(
    (question, n) => answers[n] === question.answer,
  ).length;
  const missed = questions.filter((question, n) => answers[n] !== question.answer);
  return (
    <div>
      <p className="flex items-center gap-2 text-lg font-semibold">
        <Sparkles className="size-4 text-tint-foreground" aria-hidden />
        {t("{done} of {count} right", { done: right, count: questions.length })}
      </p>
      {missed.length > 0 && (
        <>
          <p className="mt-3 text-xs font-medium text-muted-foreground">
            {t("To look at again")}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {missed.map((question, n) => {
              const source = question.from ? quiz.sources[question.from.source] : null;
              return (
                <li key={n}>
                  {question.point || question.question}
                  {source && question.from && (
                    <button
                      type="button"
                      className="ml-2 inline-flex items-center gap-0.5 text-[var(--tint-foreground)] underline underline-offset-2"
                      onClick={() => open(source)}
                    >
                      {source.kind === "notes"
                        ? t("your notes")
                        : fromLabel(source.title, question.from.page)}
                      <ArrowUpRight className="size-3" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="mt-3 text-muted-foreground">
        {t("Saved as a check of {topic}.", { topic: topic.title })}
      </p>
      <div className="mt-4 flex justify-end">
        <button type="button" className={PRIMARY_BUTTON} onClick={onClose}>
          {t("Done")}
        </button>
      </div>
    </div>
  );
}
