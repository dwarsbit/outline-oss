import { invoke } from "@tauri-apps/api/core";
import { serverTurn, type SendTurn } from "@scholarkit/assistant";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { ServerError, type Answer } from "@scholarkit/editor/lib/account";
import { formatNumber, t, tn } from "@scholarkit/i18n";
import type {
  OutlineQuizRequest,
  OutlineQuizResponse,
  OutlineQuizSource,
  OutlineQuizSourceState,
  OutlineQuizSourcesRequest,
  OutlineQuizSourcesResponse,
  OutlineQuizTopic,
  QuizMasterAnswerRequest,
  QuizMasterAnswerResponse,
  QuizMasterAskRequest,
  QuizMasterAskResponse,
  QuizMasterPlanRequest,
  QuizMasterPlanResponse,
  QuizNoText,
} from "@scholarkit/contracts";
import { lectureOf } from "./audit";
import {
  addDays,
  daysBetween,
  mondayOf,
  type BinderRef,
  type Check,
  type Course,
  type Day,
  type Topic,
} from "./year";

/**
 * Quiz me: our model (Plus and Pro) writes a few multiple-choice questions on a topic,
 * from the lecture notes and readings the student picks, and the score becomes a check
 * of the topic. The server reads the notes in Cursive and the readings in Binder, and
 * keeps only the questions it finds in them (POST /api/outline/quiz/sources and
 * /api/outline/quiz).
 */

/** How many questions a quiz has. */
export const QUIZ_LENGTH = 5;

/** The source a quiz's check names. */
export const QUIZ_SOURCE = "Quiz me";

export interface QuizQuestion {
  question: string;
  /** Four choices. */
  choices: string[];
  /** The index of the right one. */
  answer: number;
  /** What the question tests, in a few words. */
  point: string;
  /** Why the right choice is right. */
  why: string;
  /** The passage it comes from: the source's place in the quiz's sources, its page and the words. */
  from?: { source: number; page: number | null; quote: string } | null;
}

/** The desktop app's fetch for the server: through Rust, which adds the account's token. */
const desktopFetch: typeof fetch = async (input, init) => {
  const path =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.pathname
        : input.url;
  const answer = await invoke<Answer>("server_request", {
    method: init?.method ?? "GET",
    path,
    json: typeof init?.body === "string" ? init.body : null,
    bytes: null,
  });
  return new Response(answer.body || null, {
    status: answer.status,
    headers: { "content-type": "text/event-stream" },
  });
};

/** One turn on our model, from the browser or the desktop app: for work-back plans. */
export const quizTurn = (): SendTurn =>
  serverTurn({ app: "outline", fetch: isDesktop ? desktopFetch : undefined });

/** A question with its choices in another order, so the right one isn't always first. */
export function shuffled(question: QuizQuestion, random = Math.random): QuizQuestion {
  const order = question.choices.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...question,
    choices: order.map((index) => question.choices[index]),
    answer: order.indexOf(question.answer),
  };
}

/** The check a finished quiz adds: its score, and what was missed. */
export function quizCheck(
  questions: QuizQuestion[],
  answers: number[],
  today: Day,
): Check {
  const missed = questions.filter((question, n) => answers[n] !== question.answer);
  const points = missed.map((question) => question.point).filter(Boolean);
  return {
    on: today,
    source: QUIZ_SOURCE,
    score: { done: questions.length - missed.length, total: questions.length },
    rating: null,
    note: points.length > 0 ? t("Missed: {points}", { points: points.join(", ") }) : "",
  };
}

/** The server, for Quiz me: signed in only. */
export interface QuizServer {
  quizSources(request: OutlineQuizSourcesRequest): Promise<OutlineQuizSourcesResponse>;
  quiz(request: OutlineQuizRequest): Promise<OutlineQuizResponse>;
  quizMasterPlan(request: QuizMasterPlanRequest): Promise<QuizMasterPlanResponse>;
  quizMasterAnswer(request: QuizMasterAnswerRequest): Promise<QuizMasterAnswerResponse>;
  quizMasterAsk(request: QuizMasterAskRequest): Promise<QuizMasterAskResponse>;
}

/** The most sources the server looks at, and the most a quiz reads. */
export const MOST_CANDIDATES = 12;
export const MOST_PICKED = 8;

/** The topic as the server needs it: what it covers and where it went wrong before. */
export function quizTopic(course: Course, topic: Topic): OutlineQuizTopic {
  return {
    course: course.title.slice(0, 200),
    title: topic.title.slice(0, 200),
    lecture: topic.lecture.slice(0, 100),
    covers: topic.covers.slice(0, 2000),
    notes: topic.notes.slice(0, 8000),
    missed: topic.checks
      .filter((check) => check.note.trim())
      .slice(-4)
      .map((check) => `${check.source}: ${check.note.trim()}`.slice(0, 500)),
  };
}

/** What a quiz could read: the lecture's notes page, or a reading in Binder. */
export type QuizCandidate =
  | {
      kind: "notes";
      key: string;
      source: OutlineQuizSource & { kind: "notes" };
      /** What Outline calls it. */
      title: string;
      /** The lecture it is the notes of. */
      lecture: string;
      /** Ticked to start with: our pick. */
      picked: boolean;
    }
  | {
      kind: "reading";
      key: string;
      source: OutlineQuizSource & { kind: "reading" };
      title: string;
      picked: boolean;
      binder: BinderRef;
    };

/**
 * What a quiz on a topic could read, our pick ticked: the notes page of the topic's
 * lecture, and the course's readings in Binder, those of the lecture's week ticked (or,
 * with no lecture, those for the same exam), the rest nearest the lecture first.
 */
export function quizCandidates(course: Course, topic: Topic): QuizCandidate[] {
  const lecture = lectureOf(course, topic)?.item ?? null;
  const found: QuizCandidate[] = [];
  if (lecture && course.notes && lecture.page)
    found.push({
      kind: "notes",
      key: `notes:${lecture.page.id}`,
      source: {
        kind: "notes",
        project: course.notes,
        page: lecture.page.id,
        path: lecture.page.path,
      },
      title: t("Your notes on {lecture}", { lecture: lecture.title }),
      lecture: lecture.title,
      picked: true,
    });
  const monday = lecture ? mondayOf(lecture.on) : null;
  const readings = course.items
    .filter((item) => item.kind === "reading" && item.binder)
    .map((item) => ({
      item,
      picked:
        monday !== null
          ? item.on >= monday && item.on <= addDays(monday, 6)
          : !!topic.for.trim() && item.for === topic.for,
      distance: lecture ? Math.abs(daysBetween(lecture.on, item.on)) : 0,
    }))
    .sort((a, b) => Number(b.picked) - Number(a.picked) || a.distance - b.distance);
  for (const { item, picked } of readings) {
    const ref = item.binder!;
    found.push({
      kind: "reading",
      key: `reading:${ref.binder}/${ref.item}`,
      source: { kind: "reading", binder: ref.binder, item: ref.item, path: ref.path },
      title: item.title,
      picked,
      binder: ref,
    });
  }
  return found.slice(0, MOST_CANDIDATES);
}

/** Why a reading has no text, for the person. */
function noTextReason(reason: QuizNoText): string {
  switch (reason) {
    case "no text":
      return t("no text yet: run Recognize the text in Binder");
    case "locked":
      return t("the PDF is locked");
    case "broken":
      return t("the file can't be read");
    case "too large":
      return t("the file is too large to read");
    default:
      return t("its file can't be reached right now");
  }
}

/** The line under a source: where it is and what a quiz would read of it. */
export function sourceLine(
  candidate: QuizCandidate,
  state: OutlineQuizSourceState | undefined,
  topic: Topic,
): string {
  const app = candidate.kind === "notes" ? "Cursive" : "Binder";
  if (!state) return app;
  switch (state.state) {
    case "missing":
      return [
        app,
        candidate.kind === "notes"
          ? t("the page is gone, or you can't open it")
          : t("the item is gone, or you can't open it"),
      ].join(" · ");
    case "no_text":
      return [app, noTextReason(state.reason)].join(" · ");
    case "nothing_on_topic":
      return [app, t("nothing on this topic")].join(" · ");
    case "ready": {
      const words = tn(state.words, "{count} word", "{count} words", {
        count: formatNumber(state.words),
      });
      if (state.part === "section")
        return [
          app,
          t("the part under “{heading}”", { heading: topic.title }),
          words,
        ].join(" · ");
      if (state.part === "page") return [app, t("the whole page"), words].join(" · ");
      const passages = tn(
        state.passages,
        "{count} passage on this topic",
        "{count} passages on this topic",
      );
      const pages = !state.pages
        ? null
        : state.pages.first === state.pages.last
          ? t("page {page}", { page: state.pages.first })
          : t("pages {first} to {last}", state.pages);
      return [app, pages ? `${passages}, ${pages}` : passages].join(" · ");
    }
  }
}

/** Where a question comes from, in a few words: "Field (2018), page 312". */
export function fromLabel(title: string, page: number | null): string {
  // "Field (2018), chapter 8.3: Assumptions of the linear model" is "Field (2018), chapter 8.3".
  const short = title.split(/:\s/)[0].trim();
  const source = short.length >= 8 ? short : title;
  return page === null ? source : t("{source}, page {page}", { source, page });
}

/** The questions of the server's quiz, their choices shuffled. */
export const quizQuestions = (answer: OutlineQuizResponse): QuizQuestion[] =>
  answer.questions.map((question) => shuffled(question));

/** Whether a quiz failed because the plan has no Quiz me: Free. */
export const quizNeedsPlan = (error: unknown) =>
  error instanceof ServerError && error.code === "plus_needed";

/** Why a quiz couldn't be written, for the person. */
export function quizProblem(error: unknown): string {
  if (!(error instanceof ServerError)) return t("The assistant stopped. Try again.");
  if (error.status === 401)
    return t("Sign in to your Scholarkit account to use Quiz me.");
  switch (error.code) {
    case "plus_needed":
      return t("Quiz me comes with Plus and Pro.");
    case "assistant_used_up":
      return t(
        "You've used all of this month's assistant on your plan. It starts again on the 1st.",
      );
    case "rate_limited":
      return t("Too many quizzes at once. Wait a moment.");
    case "unreadable_answer":
      return t("The assistant's quiz couldn't be read. Try again.");
    case "offline":
      return t("The server can't be reached. Check your connection.");
    case "quiz_expired":
      return t("This quiz has run out of time. Start a new one.");
    case "quiz_broken":
      return t("This quiz can't be read any more. Start a new one.");
    case "asks_used_up":
      return t("That's all the questions about this one. Go on to the next.");
    case "assistant_off":
    case "model_unavailable":
      return t("The assistant isn't available right now. Try again later.");
    default:
      return t("The assistant stopped. Try again.");
  }
}

/** Whether a quiz failed because this month's assistant is used up: on Plus, Pro has more. */
export const quizUsedUp = (error: unknown) =>
  error instanceof ServerError && error.code === "assistant_used_up";
