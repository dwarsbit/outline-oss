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
  Timer,
  X,
  Zap,
} from "lucide-react";
import type {
  OutlineQuizSourceState,
  QuizKind,
  QuizMasterPart,
} from "@scholarkit/contracts";
import {
  moreAssistantOffer,
  useAccountPlan,
  useUpgrade,
} from "@scholarkit/account-menu";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t, tn } from "@scholarkit/i18n";
import { KIND_ORDER, KINDS } from "@scholarkit/quiz";
import { confidenceOf, lectureOf } from "@/lib/audit";
import { ratingLabel } from "@/lib/labels";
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
import {
  EXAM_MINUTES,
  PRACTICE_LENGTH,
  answerableKinds,
  examFor,
  examMaterial,
  examTopics,
  markedWork,
  type QuizStyle,
} from "@/lib/quiz-master";
import type { Check, Course, Day, Deadline, Topic, TrackerItem } from "@/lib/year";
import { quizOffer } from "@/lib/upgrade-offers";
import { useOpenSource } from "@/lib/use-open-source";
import { TakeNotesButton } from "./LectureNotes";
import { QuizMaster } from "./QuizMaster";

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
  | { kind: "done"; quiz: Quiz; answers: number[] }
  | { kind: "master"; run: MasterRun };

/** A practice quiz or an exam rehearsal: its topics and the material picked for each. */
interface MasterRun {
  style: "practice" | "exam";
  topics: Topic[];
  parts: QuizMasterPart[];
  sources: QuizCandidate[][];
  /** Counts up for Practice what I missed: a new quiz. */
  n: number;
}

/**
 * Quiz me on a topic: pick how (practice, an exam rehearsal or a quick check), the kinds of
 * question and the lecture notes and readings to quiz from (our pick ticked). A quick check is
 * a few multiple-choice questions, one at a time with why the answer is right and the passage
 * it comes from; practice and exam rehearsals are the quiz master's (QuizMaster). The score is
 * saved as a check of the topic.
 */
export function QuizDialog({
  course,
  topic,
  degree,
  today,
  server,
  onAddReadings,
  onPlans,
  onSave,
  onClose,
}: {
  course: Course;
  topic: Topic;
  /** The degree's name: with the course's, it says which subject the questions are in. */
  degree: string;
  today: Day;
  /** Our server; none where there is no account, as in the demo. */
  server?: QuizServer;
  /** Adds the course's readings to Binder; none when there are none to add, or no account. */
  onAddReadings?: () => void;
  /** Opens the plans of the account, for Free; none without an account. */
  onPlans?: () => void;
  onSave: (checks: Array<{ topic: string; check: Check }>) => void;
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
  const [style, setStyle] = useState<QuizStyle>("practice");
  const [kinds, setKinds] = useState<QuizKind[]>(() => answerableKinds());
  const exam = useMemo(() => examFor(asked.course, asked.topic, today), [asked, today]);
  const examList = useMemo(
    () => (exam ? examTopics(asked.course, exam, asked.topic) : []),
    [asked, exam],
  );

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
    onSave([
      { topic: asked.topic.id, check: quizCheck(quiz.questions, answers, today) },
    ]);
    setStage({ kind: "done", quiz, answers });
  };

  /** Starts the style picked, from the sources picked (an exam rehearsal from our pick). */
  const start = (picked: QuizCandidate[]) => {
    if (style === "quick") return write(picked);
    if (style === "exam") {
      const { parts, sources } = examMaterial(asked.course, examList);
      return setStage({
        kind: "master",
        run: { style, topics: examList, parts, sources, n: 0 },
      });
    }
    practice(asked.topic, picked, 0);
  };

  const practice = (topic: Topic, picked: QuizCandidate[], n: number) =>
    setStage({
      kind: "master",
      run: {
        style: "practice",
        topics: [topic],
        parts: [
          {
            topic: quizTopic(asked.course, topic),
            sources: picked.map((one) => one.source),
          },
        ],
        sources: [picked],
        n,
      },
    });

  const startLabel =
    style === "quick"
      ? t("Write {count} questions", { count: QUIZ_LENGTH })
      : style === "exam"
        ? t("Start the rehearsal")
        : t("Start");
  const anywayLabel =
    style === "quick"
      ? t("Write {count} questions anyway", { count: QUIZ_LENGTH })
      : t("Start anyway");
  const options = (
    <StartOptions
      style={style}
      onStyle={setStyle}
      kinds={kinds}
      onKinds={setKinds}
      exam={exam}
      examTopics={examList.length}
    />
  );

  return (
    <Dialog
      title={
        stage.kind === "master" && stage.run.style === "exam" && exam
          ? t("Exam rehearsal: {exam}", { exam: exam.title })
          : t("Quiz me: {topic}", { topic: asked.topic.title })
      }
      onClose={onClose}
    >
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
          (style === "exam" && exam ? (
            <>
              {options}
              <ExamMaterial
                course={asked.course}
                topics={examList}
                onStart={() => start([])}
                onClose={onClose}
              />
            </>
          ) : candidates.length === 0 ? (
            <>
              {options}
              <NothingToRead
                course={asked.course}
                lecture={lecture}
                anyway={anywayLabel}
                onAddReadings={onAddReadings}
                onWrite={() => start([])}
                onClose={onClose}
              />
            </>
          ) : (
            <>
              {options}
              <Pick
                candidates={candidates}
                states={stage.states}
                picked={stage.picked}
                topic={asked.topic}
                label={startLabel}
                anyway={anywayLabel}
                onPick={(picked) => setStage({ ...stage, picked })}
                onWrite={() =>
                  start(candidates.filter((one) => stage.picked.includes(one.key)))
                }
                onClose={onClose}
              />
            </>
          ))}

        {stage.kind === "master" && server && (
          <QuizMaster
            key={stage.run.n}
            server={server}
            style={stage.run.style}
            topics={stage.run.topics}
            parts={stage.run.parts}
            sources={stage.run.sources}
            kinds={kinds}
            subject={asked.course.subject ?? null}
            degree={degree}
            markedWork={markedWork(asked.course)}
            today={today}
            onSave={onSave}
            onAgain={(topic, picked) => practice(topic, picked, stage.run.n + 1)}
            onClose={onClose}
          />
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
            topic={asked.topic}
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
  label,
  anyway,
  onPick,
  onWrite,
  onClose,
}: {
  candidates: QuizCandidate[];
  states: Map<string, OutlineQuizSourceState>;
  picked: string[];
  topic: Topic;
  /** The button that starts the quiz, and the same with nothing picked. */
  label: string;
  anyway: string;
  onPick: (picked: string[]) => void;
  onWrite: () => void;
  onClose: () => void;
}) {
  const ready = candidates.filter((one) => states.get(one.key)?.state === "ready");
  const full = picked.length >= MOST_PICKED;
  return (
    <div>
      <p className="mt-4 font-medium">{t("Quiz me from")}</p>
      <p className="mt-0.5 text-muted-foreground">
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
          {picked.length > 0 ? label : anyway}
        </button>
      </div>
    </div>
  );
}

/** A topic with no notes page and no readings in Binder: how to add them, or quiz anyway. */
function NothingToRead({
  course,
  lecture,
  anyway,
  onAddReadings,
  onWrite,
  onClose,
}: {
  course: Course;
  lecture: TrackerItem | null;
  /** The button that starts the quiz with nothing to read. */
  anyway: string;
  onAddReadings?: () => void;
  onWrite: () => void;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="mt-4 rounded-lg bg-muted px-4 py-3">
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
          {anyway}
        </button>
      </div>
    </div>
  );
}

/** How to be quizzed, and on which kinds of question. */
function StartOptions({
  style,
  onStyle,
  kinds,
  onKinds,
  exam,
  examTopics,
}: {
  style: QuizStyle;
  onStyle: (style: QuizStyle) => void;
  kinds: QuizKind[];
  onKinds: (kinds: QuizKind[]) => void;
  exam: Deadline | null;
  examTopics: number;
}) {
  const styles: Array<{
    style: QuizStyle;
    icon: typeof Target;
    title: string;
    text: string;
    off?: boolean;
  }> = [
    {
      style: "practice",
      icon: Target,
      title: t("Practice"),
      text: t(
        "About {count} questions that get harder as you go, with a hint and a second try.",
        { count: PRACTICE_LENGTH },
      ),
    },
    {
      style: "exam",
      icon: Timer,
      title: t("Exam rehearsal"),
      text: exam
        ? tn(
            examTopics,
            "{exam}: this topic, {minutes} minutes, no hints, marks at the end.",
            "{exam}: its {count} topics mixed, {minutes} minutes, no hints, marks at the end.",
            { exam: exam.title, minutes: EXAM_MINUTES },
          )
        : t("No exam covers this topic yet. Add one under Deadlines."),
      off: !exam,
    },
    {
      style: "quick",
      icon: Zap,
      title: t("Quick check"),
      text: t("{count} multiple-choice questions, quick to answer.", {
        count: QUIZ_LENGTH,
      }),
    },
  ];
  return (
    <div>
      <p className="font-medium">{t("How do you want to practice?")}</p>
      <div role="radiogroup" className="mt-2 grid grid-cols-3 gap-2 max-sm:grid-cols-1">
        {styles.map((one) => {
          const Icon = one.icon;
          const on = style === one.style;
          return (
            <button
              key={one.style}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={one.off}
              onClick={() => onStyle(one.style)}
              className={cn(
                "rounded-lg border px-3 py-2 text-left disabled:opacity-60",
                on
                  ? "border-[var(--tint)] bg-[var(--tint-soft)] ring-1 ring-[var(--tint)]"
                  : "hover:bg-muted/50",
              )}
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Icon className="size-3.5" aria-hidden />
                {one.title}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                {one.text}
              </span>
            </button>
          );
        })}
      </div>
      {style !== "quick" && (
        <>
          <p className="mt-4 font-medium">{t("Kinds of question")}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {KIND_ORDER.map((kind) => {
              const { label, icon: Icon } = KINDS[kind];
              const on = kinds.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={on}
                  // At least one kind stays on.
                  disabled={on && kinds.length === 1}
                  onClick={() =>
                    onKinds(on ? kinds.filter((one) => one !== kind) : [...kinds, kind])
                  }
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium",
                    on
                      ? "border-[var(--tint-edge)] bg-[var(--tint-soft)] text-[var(--tint-foreground)]"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {t(label)}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t(
              "Quiz me picks what fits the topic. Turn off what you can't answer right now, such as sketches without a pen or mouse.",
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** What an exam rehearsal reads: our pick of notes and readings for each of its topics. */
function ExamMaterial({
  course,
  topics,
  onStart,
  onClose,
}: {
  course: Course;
  topics: Topic[];
  onStart: () => void;
  onClose: () => void;
}) {
  const { sources } = examMaterial(course, topics);
  return (
    <div>
      <p className="mt-4 font-medium">{t("Quiz me from")}</p>
      <p className="mt-0.5 text-muted-foreground">
        {t("Your notes and readings for each topic, as we picked them.")}
      </p>
      <ul className="mt-3 divide-y rounded-lg border">
        {topics.map((topic, n) => (
          <li key={topic.id} className="flex items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{topic.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {sources[n].length > 0
                  ? sources[n].map((one) => one.title).join(" · ")
                  : t("No notes or readings: from what it covers")}
              </span>
            </span>
            <span className="flex-none text-xs text-muted-foreground">
              {ratingLabel(confidenceOf(topic).rating)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={BUTTON} onClick={onClose}>
          {t("Cancel")}
        </button>
        <button type="button" className={PRIMARY_BUTTON} onClick={onStart}>
          {t("Start the rehearsal")}
        </button>
      </div>
    </div>
  );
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
