import { useEffect, useState } from "react";
import { Check as CheckIcon, LoaderCircle, Sparkles, X } from "lucide-react";
import type { SendTurn } from "@scholarkit/assistant";
import { BUTTON, Dialog, PRIMARY_BUTTON } from "@scholarkit/editor/components/Dialog";
import { cn } from "@scholarkit/editor/lib/cn";
import { currentLanguage, t } from "@scholarkit/i18n";
import {
  QUIZ_LENGTH,
  quizCheck,
  quizProblem,
  writeQuiz,
  type QuizQuestion,
} from "@/lib/quiz";
import type { Check, Course, Day, Topic } from "@/lib/year";

type Stage =
  | { kind: "writing" }
  | { kind: "failed"; problem: string }
  | { kind: "asking"; questions: QuizQuestion[]; at: number; answers: number[] }
  | { kind: "done"; questions: QuizQuestion[]; answers: number[] };

/**
 * Quiz me on a topic: the assistant writes a few questions, one comes at a time with
 * why the answer is right, and the score is saved as a check of the topic.
 */
export function QuizDialog({
  course,
  topic,
  today,
  send,
  onSave,
  onClose,
}: {
  course: Course;
  topic: Topic;
  today: Day;
  /** Our model; none where there is no account, as in the demo. */
  send?: SendTurn;
  onSave: (check: Check) => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage>(() =>
    send
      ? { kind: "writing" }
      : {
          kind: "failed",
          problem: t("Sign in to your Scholarkit account to use Quiz me."),
        },
  );
  const [attempt, setAttempt] = useState(0);
  // The topic as it was when the quiz opened: a check it adds doesn't write a new quiz.
  const [asked] = useState(() => ({ course, topic }));

  useEffect(() => {
    if (!send) return;
    const stop = new AbortController();
    writeQuiz(send, asked.course, asked.topic, currentLanguage(), stop.signal).then(
      (questions) => {
        if (!stop.signal.aborted)
          setStage({ kind: "asking", questions, at: 0, answers: [] });
      },
      (error: unknown) => {
        if (!stop.signal.aborted)
          setStage({ kind: "failed", problem: quizProblem(error) });
      },
    );
    return () => stop.abort();
  }, [send, asked, attempt]);

  const finish = (questions: QuizQuestion[], answers: number[]) => {
    onSave(quizCheck(questions, answers, today));
    setStage({ kind: "done", questions, answers });
  };

  return (
    <Dialog title={t("Quiz me: {topic}", { topic: topic.title })} onClose={onClose}>
      <div className="quiz mt-3 text-[13px]">
        {stage.kind === "writing" && (
          <>
            <p
              className="flex items-center gap-2 py-6 text-muted-foreground"
              role="status"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {t("Writing {count} questions on {topic}…", {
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

        {stage.kind === "failed" && (
          <>
            <p className="py-4" role="alert">
              {stage.problem}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON} onClick={onClose}>
                {t("Close")}
              </button>
              {send && (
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
              )}
            </div>
          </>
        )}

        {stage.kind === "asking" && (
          <Question
            key={stage.at}
            question={stage.questions[stage.at]}
            number={stage.at + 1}
            count={stage.questions.length}
            last={stage.at === stage.questions.length - 1}
            onNext={(answer) => {
              const answers = [...stage.answers, answer];
              if (stage.at === stage.questions.length - 1)
                finish(stage.questions, answers);
              else setStage({ ...stage, at: stage.at + 1, answers });
            }}
          />
        )}

        {stage.kind === "done" && (
          <Result
            questions={stage.questions}
            answers={stage.answers}
            topic={topic}
            onClose={onClose}
          />
        )}
      </div>
    </Dialog>
  );
}

function Question({
  question,
  number,
  count,
  last,
  onNext,
}: {
  question: QuizQuestion;
  number: number;
  count: number;
  last: boolean;
  onNext: (answer: number) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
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
  questions,
  answers,
  topic,
  onClose,
}: {
  questions: QuizQuestion[];
  answers: number[];
  topic: Topic;
  onClose: () => void;
}) {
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
            {missed.map((question, n) => (
              <li key={n}>{question.point || question.question}</li>
            ))}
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
