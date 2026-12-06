import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check as CheckIcon,
  CircleDot,
  LoaderCircle,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  QuizKind,
  QuizMasterAnswer,
  QuizMasterPart,
  QuizMasterPlanResponse,
  QuizMasterQuestion,
  QuizMasterResult,
  QuizSubject,
} from "@scholarkit/contracts";
import {
  moreAssistantOffer,
  useAccountPlan,
  useUpgrade,
} from "@scholarkit/account-menu";
import {
  BUTTON,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t, tn } from "@scholarkit/i18n";
import {
  AnswerInput,
  answerOf,
  emptyDraft,
  Hint,
  KINDS,
  Marks,
  QuestionKind,
  QuestionPrompt,
  Quote,
  type Draft,
} from "@scholarkit/quiz";
import { confidenceOf } from "@/lib/audit";
import { ratingLabel } from "@/lib/labels";
import {
  quizNeedsPlan,
  quizProblem,
  quizUsedUp,
  type QuizCandidate,
  type QuizServer,
} from "@/lib/quiz";
import {
  ASKS_PER_QUESTION,
  EXAM_MINUTES,
  PRACTICE_LENGTH,
  clock,
  nextLevel,
  nextQuestion,
  quizMasterChecks,
  scoreOf,
  startLevel,
  verdictOf,
  withCheck,
  type Asked,
} from "@/lib/quiz-master";
import { quizOffer } from "@/lib/upgrade-offers";
import type { Check, Day, Topic } from "@/lib/year";
import { useOpenSource } from "@/lib/use-open-source";

type Run =
  | { kind: "writing" }
  | {
      kind: "failed";
      problem: string;
      retry: (() => void) | null;
      plans?: boolean;
      usedUp?: boolean;
    }
  | { kind: "practice"; plan: QuizMasterPlanResponse }
  | {
      kind: "exam";
      plan: QuizMasterPlanResponse;
      endsAt: number;
      drafts: Record<string, Draft>;
      marking: boolean;
      problem: string | null;
    }
  | { kind: "done"; plan: QuizMasterPlanResponse; asked: Asked[] };

/**
 * Practice or an exam rehearsal: our model writes the quiz, practice asks one question at a
 * time, harder as it goes right, with a hint and a second try; an exam rehearsal asks them all
 * against the clock and marks them at the end. The result is saved as checks of the topics
 * when the person leaves it.
 */
export function QuizMaster({
  server,
  style,
  topics,
  parts,
  sources,
  kinds,
  subject,
  degree,
  markedWork,
  today,
  onSave,
  onAgain,
  onClose,
}: {
  server: QuizServer;
  style: "practice" | "exam";
  /** The topics, in the order of the parts. */
  topics: Topic[];
  parts: QuizMasterPart[];
  /** Each part's sources, in the order sent: where a quote comes from. */
  sources: QuizCandidate[][];
  kinds: QuizKind[];
  subject: QuizSubject | null;
  degree: string;
  markedWork: string[];
  today: Day;
  onSave: (checks: Array<{ topic: string; check: Check }>) => void;
  /** Practice what I missed: a topic as it is with the new check, and its sources. */
  onAgain: (topic: Topic, sources: QuizCandidate[]) => void;
  onClose: () => void;
}) {
  const [run, setRun] = useState<Run>({ kind: "writing" });
  const [attempt, setAttempt] = useState(0);
  const upgrade = useUpgrade();
  const accountPlan = useAccountPlan();

  // The checks to save once the person leaves the result: a mark can still change there.
  const unsaved = useRef<Array<{ topic: string; check: Check }> | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  }, [onSave]);
  useEffect(
    () => () => {
      if (unsaved.current) save.current(unsaved.current);
      unsaved.current = null;
    },
    [],
  );

  const failed = (error: unknown, retry: () => void) => {
    const plans = quizNeedsPlan(error);
    if (plans) upgrade?.(quizOffer());
    return {
      kind: "failed" as const,
      problem: quizProblem(error),
      plans,
      usedUp: quizUsedUp(error),
      retry,
    };
  };

  // The quiz.
  useEffect(() => {
    let current = true;
    server
      .quizMasterPlan({
        style,
        parts,
        kinds,
        language: currentLanguage(),
        degree: degree.slice(0, 200),
        subject,
        markedWork,
      })
      .then(
        (plan) => {
          if (!current) return;
          setRun(
            style === "practice"
              ? { kind: "practice", plan }
              : {
                  kind: "exam",
                  plan,
                  endsAt: Date.now() + EXAM_MINUTES * 60_000,
                  drafts: Object.fromEntries(
                    plan.questions.map((one) => [one.id, emptyDraft(one)]),
                  ),
                  marking: false,
                  problem: null,
                },
          );
        },
        (error: unknown) => {
          if (current)
            setRun(
              failed(error, () => {
                setRun({ kind: "writing" });
                setAttempt((n) => n + 1);
              }),
            );
        },
      );
    return () => {
      current = false;
    };
    // The quiz is written once, and again on Try again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const finish = (plan: QuizMasterPlanResponse, asked: Asked[]) => {
    unsaved.current = quizMasterChecks(asked, topics, today);
    setRun({ kind: "done", plan, asked });
  };

  const handIn = async (run: Run & { kind: "exam" }) => {
    if (run.marking) return;
    setRun({ ...run, marking: true, problem: null });
    const answers = run.plan.questions.flatMap((question) => {
      const answer = answerOf(run.drafts[question.id]);
      return answer ? [{ id: question.id, answer }] : [];
    });
    try {
      const results =
        answers.length > 0
          ? (await server.quizMasterAnswer({ token: run.plan.token, answers })).results
          : [];
      finish(
        run.plan,
        run.plan.questions.map((question) => ({
          question,
          answer: answers.find((one) => one.id === question.id)?.answer ?? null,
          result: results.find((one) => one.id === question.id) ?? null,
          second: false,
        })),
      );
    } catch (error) {
      setRun({ ...run, marking: false, problem: quizProblem(error) });
    }
  };

  return (
    <div className="quiz-master">
      {run.kind === "writing" && (
        <>
          <p
            className="flex items-center gap-2 py-6 text-muted-foreground"
            role="status"
          >
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {style === "practice"
              ? t("Writing your practice quiz…")
              : t("Writing your exam rehearsal…")}
          </p>
          <div className="flex justify-end">
            <button type="button" className={BUTTON} onClick={onClose}>
              {t("Cancel")}
            </button>
          </div>
        </>
      )}

      {run.kind === "failed" && (
        <>
          <p className="py-4" role="alert">
            {run.problem}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={BUTTON} onClick={onClose}>
              {t("Close")}
            </button>
            {run.usedUp && accountPlan === "plus"
              ? upgrade && (
                  <button
                    type="button"
                    className={PRIMARY_BUTTON}
                    onClick={() => upgrade(moreAssistantOffer())}
                  >
                    {t("Get more with Pro")}
                  </button>
                )
              : run.plans
                ? upgrade && (
                    <button
                      type="button"
                      className={PRIMARY_BUTTON}
                      onClick={() => upgrade(quizOffer())}
                    >
                      {t("See plans")}
                    </button>
                  )
                : run.retry && (
                    <button
                      type="button"
                      className={PRIMARY_BUTTON}
                      onClick={run.retry}
                    >
                      {t("Try again")}
                    </button>
                  )}
          </div>
        </>
      )}

      {run.kind === "practice" && (
        <Practice
          server={server}
          plan={run.plan}
          topics={topics}
          sources={sources}
          onDone={(asked) => finish(run.plan, asked)}
        />
      )}

      {run.kind === "exam" && (
        <Exam
          plan={run.plan}
          topics={topics}
          endsAt={run.endsAt}
          drafts={run.drafts}
          marking={run.marking}
          problem={run.problem}
          onDraft={(id, draft) =>
            setRun((now) =>
              now.kind === "exam"
                ? { ...now, drafts: { ...now.drafts, [id]: draft } }
                : now,
            )
          }
          onHandIn={() => void handIn(run)}
        />
      )}

      {run.kind === "done" && (
        <Result
          server={server}
          style={style}
          plan={run.plan}
          asked={run.asked}
          topics={topics}
          sources={sources}
          today={today}
          onRemark={(n, result) => {
            const asked = run.asked.map((one, i) =>
              i === n ? { ...one, result } : one,
            );
            finish(run.plan, asked);
          }}
          onAgain={(part) => {
            const checks = quizMasterChecks(run.asked, topics, today);
            const check = checks.find((one) => one.topic === topics[part].id)?.check;
            onAgain(
              check ? withCheck(topics[part], check) : topics[part],
              sources[part],
            );
          }}
          onClose={onClose}
        />
      )}
    </div>
  );
}

/** The quiz so far, one bar a question: green right, amber partly, red wrong, tint now. */
function Progress({
  count,
  asked,
  at,
  label,
}: {
  count: number;
  asked: Asked[];
  at: number | null;
  label: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <div className="flex flex-1 gap-1" aria-hidden>
        {Array.from({ length: count }, (_, n) => {
          const one = asked[n];
          const verdict = one ? verdictOf(one) : null;
          return (
            <span
              key={n}
              className={cn(
                "h-1 flex-1 rounded-full",
                verdict === "right"
                  ? "bg-success"
                  : verdict === "partly"
                    ? "bg-warning"
                    : verdict === "wrong"
                      ? "bg-destructive"
                      : n === at
                        ? "bg-[var(--tint)]"
                        : "bg-muted",
              )}
            />
          );
        })}
      </div>
      <span className="flex-none rounded-full bg-[var(--tint-soft)] px-2 py-0.5 text-xs font-medium text-[var(--tint-foreground)]">
        {label}
      </span>
    </div>
  );
}

/** Where a result's quote comes from, and Open in Cursive or Binder. */
function ResultQuote({
  result,
  sources,
}: {
  result: QuizMasterResult;
  sources: QuizCandidate[][];
}) {
  const open = useOpenSource();
  const from = result.from;
  const source = from ? sources[from.part]?.[from.source] : undefined;
  if (!from || !source) return null;
  return (
    <Quote
      quote={from.quote}
      source={
        source.kind === "notes"
          ? t("From your notes on {lecture}", { lecture: source.lecture })
          : t("From {source}", { source: source.title })
      }
      page={from.page}
      app={source.kind === "notes" ? "cursive" : "binder"}
      onOpen={() => open(source)}
    />
  );
}

/** Practice: one question at a time, the next picked by how the last went. */
function Practice({
  server,
  plan,
  topics,
  sources,
  onDone,
}: {
  server: QuizServer;
  plan: QuizMasterPlanResponse;
  topics: Topic[];
  sources: QuizCandidate[][];
  onDone: (asked: Asked[]) => void;
}) {
  const count = Math.min(PRACTICE_LENGTH, plan.questions.length);
  const [asked, setAsked] = useState<Asked[]>([]);
  const [level, setLevel] = useState(() => startLevel(topics[0]));
  const question = useMemo(
    () =>
      nextQuestion(
        plan.questions,
        asked.map((one) => one.question.id),
        level,
      ),
    [plan, asked, level],
  );
  if (!question) return null;
  return (
    <>
      <Progress
        count={count}
        asked={asked}
        at={asked.length}
        label={t("Practice · {number} of {count}", { number: asked.length + 1, count })}
      />
      {asked.length === 0 && !plan.fromMaterial && sources[0].length > 0 && (
        <p className="mb-3 rounded-md bg-muted px-3 py-2 text-muted-foreground">
          {t(
            "What you picked has too little on this topic, so these questions come from the topic's name and what it covers.",
          )}
        </p>
      )}
      <PracticeQuestion
        key={question.id}
        server={server}
        token={plan.token}
        question={question}
        sources={sources}
        last={asked.length + 1 >= count}
        onNext={(one) => {
          const next = [...asked, one];
          const left = plan.questions.length - next.length;
          if (next.length >= count || left === 0) onDone(next);
          else {
            setAsked(next);
            setLevel(nextLevel(level, verdictOf(one)));
          }
        }}
      />
    </>
  );
}

function PracticeQuestion({
  server,
  token,
  question,
  sources,
  last,
  onNext,
}: {
  server: QuizServer;
  token: string;
  question: QuizMasterQuestion;
  sources: QuizCandidate[][];
  last: boolean;
  onNext: (asked: Asked) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(question));
  const [marked, setMarked] = useState<QuizMasterAnswer | null>(null);
  const [result, setResult] = useState<QuizMasterResult | null>(null);
  const [second, setSecond] = useState(false);
  const [final, setFinal] = useState(false);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const answer = answerOf(draft);

  const check = async () => {
    if (!answer || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const { results } = await server.quizMasterAnswer({
        token,
        answers: [{ id: question.id, answer }],
      });
      const one = results[0];
      setMarked(answer);
      setResult(one);
      if (one.verdict === "right" || second) setFinal(true);
    } catch (error) {
      setProblem(quizProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <QuestionKind question={question} />
      <QuestionPrompt question={question} />
      {hint && question.hint && <Hint hint={question.hint} />}
      <AnswerInput
        question={question}
        draft={draft}
        onChange={setDraft}
        disabled={busy || result !== null}
        result={final && result ? result : undefined}
      />
      {result && <Marks question={question} result={result} showAnswer={final} />}
      {final && result && <ResultQuote result={result} sources={sources} />}
      {problem && (
        <p className="mt-3 text-destructive" role="alert">
          {problem}
        </p>
      )}
      {asking && (
        <AskAbout
          server={server}
          token={token}
          question={question}
          answer={marked}
          onRemark={(remark) => {
            setResult(remark);
            if (remark.verdict === "right") setFinal(true);
          }}
        />
      )}
      {question.kind === "sketch" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 flex-none" aria-hidden />
          {t("Your sketch goes to our model to be marked, and isn't kept.")}
        </p>
      )}
      <div className="mt-4 flex items-center gap-2">
        <span className="flex-1">
          {!asking && (
            <button
              type="button"
              className={cn(QUIET_BUTTON, "-ml-3")}
              onClick={() => setAsking(true)}
            >
              {t("Ask about this")}
            </button>
          )}
        </span>
        {!result && question.hint && !hint && (
          <button type="button" className={BUTTON} onClick={() => setHint(true)}>
            {t("Hint")}
          </button>
        )}
        {!result && (
          <button
            type="button"
            className={cn(PRIMARY_BUTTON, "inline-flex items-center gap-1.5")}
            disabled={!answer || busy}
            onClick={() => void check()}
          >
            {busy && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
            {t("Check")}
          </button>
        )}
        {result && !final && (
          <>
            <button type="button" className={BUTTON} onClick={() => setFinal(true)}>
              {t("Show the answer")}
            </button>
            <button
              type="button"
              className={PRIMARY_BUTTON}
              onClick={() => {
                setSecond(true);
                setResult(null);
              }}
            >
              {t("Try again")}
            </button>
          </>
        )}
        {result && final && (
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => onNext({ question, answer: marked, result, second })}
          >
            {last ? t("See how it went") : t("Next question")}
          </button>
        )}
      </div>
    </div>
  );
}

/** Ask about this question: up to three questions, held to it. */
function AskAbout({
  server,
  token,
  question,
  answer,
  onRemark,
}: {
  server: QuizServer;
  token: string;
  question: QuizMasterQuestion;
  answer: QuizMasterAnswer | null;
  onRemark: (result: QuizMasterResult) => void;
}) {
  const [history, setHistory] = useState<
    Array<{ role: "student" | "master"; text: string }>
  >([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const asks = history.filter((one) => one.role === "student").length;
  const left = ASKS_PER_QUESTION - asks;

  const send = async () => {
    const text = message.trim();
    if (!text || busy || left <= 0) return;
    setBusy(true);
    setProblem(null);
    const asked = [...history, { role: "student" as const, text }];
    setHistory(asked);
    setMessage("");
    try {
      const reply = await server.quizMasterAsk({
        token,
        id: question.id,
        message: text,
        history: history.slice(-6),
        answer,
      });
      if (reply.remark) onRemark(reply.remark);
      setHistory([
        ...asked,
        {
          role: "master",
          text:
            reply.reply.trim() ||
            t(
              "I looked at your answer again against the material, and the mark stands.",
            ),
        },
      ]);
    } catch (error) {
      setHistory(history);
      setMessage(text);
      setProblem(quizProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t pt-3">
      {history.length > 0 && (
        <ul className="mb-3 flex flex-col gap-2">
          {history.map((one, n) =>
            one.role === "student" ? (
              <li
                key={n}
                className="ml-auto max-w-[85%] rounded-lg bg-muted px-3 py-1.5"
              >
                {one.text}
              </li>
            ) : (
              <li key={n} className="flex max-w-[92%] gap-2">
                <span className="flex size-6 flex-none items-center justify-center rounded-md bg-[var(--tint-soft)] text-[var(--tint-foreground)]">
                  <Sparkles className="size-3.5" aria-hidden />
                </span>
                <span className="pt-0.5">{one.text}</span>
              </li>
            ),
          )}
          {busy && (
            <li className="flex items-center gap-2 text-muted-foreground" role="status">
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              {t("Thinking…")}
            </li>
          )}
        </ul>
      )}
      {problem && (
        <p className="mb-2 text-destructive" role="alert">
          {problem}
        </p>
      )}
      {left > 0 ? (
        <form
          className="flex items-center gap-2 rounded-md border bg-background pr-1 focus-within:border-ring"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <input
            autoFocus
            value={message}
            maxLength={600}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t("Ask about this question")}
            aria-label={t("Ask about this question")}
            className="h-8 min-w-0 flex-1 bg-transparent px-2.5 outline-none"
          />
          <button
            type="submit"
            className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            disabled={!message.trim() || busy}
            aria-label={t("Send")}
          >
            <SendHorizontal className="size-3.5" aria-hidden />
          </button>
        </form>
      ) : (
        <p className="text-xs text-muted-foreground">
          {tn(
            ASKS_PER_QUESTION,
            "You've asked the {count} question you can about this one.",
            "You've asked the {count} questions you can about this one.",
          )}
        </p>
      )}
    </div>
  );
}

/** An exam rehearsal: every question, against the clock, marked when handed in. */
function Exam({
  plan,
  topics,
  endsAt,
  drafts,
  marking,
  problem,
  onDraft,
  onHandIn,
}: {
  plan: QuizMasterPlanResponse;
  topics: Topic[];
  endsAt: number;
  drafts: Record<string, Draft>;
  marking: boolean;
  problem: string | null;
  onDraft: (id: string, draft: Draft) => void;
  onHandIn: () => void;
}) {
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const left = (endsAt - now) / 1000;
  const handIn = useRef(onHandIn);
  useEffect(() => {
    handIn.current = onHandIn;
  }, [onHandIn]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const over = left <= 0;
  useEffect(() => {
    if (over) handIn.current();
  }, [over]);

  const { questions } = plan;
  const question = questions[at];
  const answered = questions.filter((one) => answerOf(drafts[one.id])).length;
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <div className="flex flex-1 gap-1">
          {questions.map((one, n) => (
            <button
              key={one.id}
              type="button"
              onClick={() => setAt(n)}
              aria-label={t("Question {number}", { number: n + 1 })}
              aria-current={n === at}
              className={cn(
                "h-1 flex-1 rounded-full",
                n === at
                  ? "bg-[var(--tint)]"
                  : answerOf(drafts[one.id])
                    ? "bg-[var(--tint-edge)]"
                    : "bg-muted",
              )}
            />
          ))}
        </div>
        <span
          className={cn(
            "flex-none rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
            left < 300
              ? "bg-destructive/10 text-destructive"
              : "bg-[var(--tint-soft)] text-[var(--tint-foreground)]",
          )}
          role="timer"
        >
          {t("{number} of {count} · {time} left", {
            number: at + 1,
            count: questions.length,
            time: clock(left),
          })}
        </span>
      </div>
      <QuestionKind
        question={question}
        about={topics.length > 1 ? topics[question.part]?.title : undefined}
      />
      <QuestionPrompt question={question} />
      <AnswerInput
        key={question.id}
        question={question}
        draft={drafts[question.id]}
        onChange={(draft) => onDraft(question.id, draft)}
        disabled={marking}
      />
      {question.kind === "sketch" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 flex-none" aria-hidden />
          {t("Your sketch goes to our model to be marked, and isn't kept.")}
        </p>
      )}
      {problem && (
        <p className="mt-3 text-destructive" role="alert">
          {problem}
        </p>
      )}
      <div className="mt-4 flex items-center gap-2">
        <span className="flex-1 text-xs text-muted-foreground">
          {t("{done} of {count} answered", { done: answered, count: questions.length })}
        </span>
        {at > 0 && (
          <button
            type="button"
            className={BUTTON}
            disabled={marking}
            onClick={() => setAt(at - 1)}
          >
            {t("Previous question")}
          </button>
        )}
        {at < questions.length - 1 && (
          <button
            type="button"
            className={at === questions.length - 1 ? BUTTON : PRIMARY_BUTTON}
            disabled={marking}
            onClick={() => setAt(at + 1)}
          >
            {t("Next question")}
          </button>
        )}
        {(at === questions.length - 1 || marking || problem) && (
          <button
            type="button"
            className={cn(PRIMARY_BUTTON, "inline-flex items-center gap-1.5")}
            disabled={marking}
            onClick={onHandIn}
          >
            {marking && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
            {marking ? t("Marking…") : t("Hand in")}
          </button>
        )}
      </div>
    </>
  );
}

const VERDICT_ICON = {
  right: CheckIcon,
  partly: CircleDot,
  wrong: X,
};

/** How it went: the score, each question with its mark, and the checks it saves. */
function Result({
  server,
  style,
  plan,
  asked,
  topics,
  sources,
  today,
  onRemark,
  onAgain,
  onClose,
}: {
  server: QuizServer;
  style: "practice" | "exam";
  plan: QuizMasterPlanResponse;
  asked: Asked[];
  topics: Topic[];
  sources: QuizCandidate[][];
  today: Day;
  onRemark: (n: number, result: QuizMasterResult) => void;
  onAgain: (part: number) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const { right, partly, total } = scoreOf(asked);
  const checks = quizMasterChecks(asked, topics, today);
  // Practice what I missed: the topic with the most missed, the first when it's a tie.
  const missedBy = topics.map(
    (_, part) =>
      asked.filter((one) => one.question.part === part && verdictOf(one) !== "right")
        .length,
  );
  const most = Math.max(0, ...missedBy);
  const again = most > 0 ? missedBy.indexOf(most) : -1;
  const only = checks.length === 1 ? checks[0] : null;
  const topic = only ? topics.find((one) => one.id === only.topic) : undefined;
  const before = topic ? confidenceOf(topic).rating : null;
  const after =
    topic && only ? confidenceOf(withCheck(topic, only.check)).rating : null;

  return (
    <div>
      <p className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold">
          {t("{done} of {count}", { done: right, count: total })}
        </span>
        <span className="text-muted-foreground">
          {partly > 0 ? t("right, {count} partly", { count: partly }) : t("right")}
        </span>
      </p>
      <div className="mt-3">
        <Progress
          count={total}
          asked={asked}
          at={null}
          label={
            style === "practice" ? t("Practice · done") : t("Exam rehearsal · done")
          }
        />
      </div>
      <ul className="divide-y">
        {asked.map((one, n) => {
          const verdict = verdictOf(one);
          const Kind = KINDS[one.question.kind].icon;
          const Mark = VERDICT_ICON[verdict];
          const expanded = open === n;
          return (
            <li key={one.question.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 py-1.5 text-left hover:bg-muted/50"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : n)}
              >
                <Kind
                  className="size-3.5 flex-none text-muted-foreground"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {one.question.point || one.question.prompt}
                  {topics.length > 1 && (
                    <span className="text-muted-foreground">
                      {" · "}
                      {topics[one.question.part]?.title}
                    </span>
                  )}
                </span>
                {!one.result ? (
                  <span className="text-xs text-muted-foreground">
                    {t("Not answered")}
                  </span>
                ) : verdict === "partly" ? (
                  <span className="text-xs text-warning">{t("Partly")}</span>
                ) : (
                  <Mark
                    className={cn(
                      "size-4 flex-none",
                      verdict === "right" ? "text-success" : "text-destructive",
                    )}
                    aria-label={verdict === "right" ? t("Right") : t("Wrong")}
                  />
                )}
              </button>
              {expanded && (
                <div className="pb-3 pt-1">
                  <QuestionPrompt question={one.question} />
                  {one.result ? (
                    <>
                      <Marks question={one.question} result={one.result} />
                      <ResultQuote result={one.result} sources={sources} />
                    </>
                  ) : (
                    <p className="text-muted-foreground">
                      {t("You didn't answer this one.")}
                    </p>
                  )}
                  <AskAbout
                    server={server}
                    token={plan.token}
                    question={one.question}
                    answer={one.answer}
                    onRemark={(result) => onRemark(n, result)}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {checks.length > 0 && (
        <div className="mt-3 flex gap-2 rounded-md bg-muted px-3 py-2">
          <CheckIcon className="mt-0.5 size-4 flex-none" aria-hidden />
          <div>
            {only && topic ? (
              <>
                <p>
                  {t("Saved as a check of the topic:")}{" "}
                  <span className="text-muted-foreground">
                    {[
                      t("Quiz me"),
                      t("{done} of {count}", {
                        done: only.check.score?.done ?? 0,
                        count: only.check.score?.total ?? 0,
                      }),
                      only.check.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </p>
                {before !== after && (
                  <p>
                    {t("Confidence goes from {before} to {after}.", {
                      before: ratingLabel(before),
                      after: ratingLabel(after),
                    })}
                  </p>
                )}
              </>
            ) : (
              <p>
                {tn(
                  checks.length,
                  "Saved as a check of {count} topic.",
                  "Saved as a check of each of the {count} topics.",
                )}
              </p>
            )}
          </div>
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          className={again >= 0 ? BUTTON : PRIMARY_BUTTON}
          onClick={onClose}
        >
          {t("Close")}
        </button>
        {again >= 0 && (
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => onAgain(again)}
          >
            {topics.length > 1
              ? t("Practice {topic}", { topic: topics[again].title })
              : t("Practice what I missed")}
          </button>
        )}
      </div>
    </div>
  );
}
