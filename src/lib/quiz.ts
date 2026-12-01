import { invoke } from "@tauri-apps/api/core";
import {
  AssistantError,
  serverTurn,
  type AssistantReply,
  type ChatMessage,
  type SendTurn,
  type ToolSpec,
} from "@scholarkit/assistant";
import { isDesktop } from "@scholarkit/editor/lib/platform";
import { t } from "@scholarkit/i18n";
import type { Answer } from "@scholarkit/editor/lib/account";
import type { Check, Course, Day, Topic } from "./year";

/**
 * Quiz me: the assistant on our model (Plus and Pro) writes a few multiple-choice
 * questions on a topic, and the score becomes a check of the topic. The browser asks
 * the server with its session; the desktop app asks through Rust, which holds the token.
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

/** One turn on our model, from the browser or the desktop app. */
export const quizTurn = (): SendTurn =>
  serverTurn({ app: "outline", fetch: isDesktop ? desktopFetch : undefined });

const QUIZ_TOOL: ToolSpec = {
  type: "function",
  function: {
    name: "write_quiz",
    description: "Hands over the quiz. Call it once, with every question.",
    parameters: {
      type: "object",
      properties: {
        questions: {
          type: "array",
          minItems: QUIZ_LENGTH,
          maxItems: QUIZ_LENGTH,
          items: {
            type: "object",
            properties: {
              question: { type: "string" },
              choices: {
                type: "array",
                items: { type: "string" },
                minItems: 4,
                maxItems: 4,
              },
              answer: {
                type: "integer",
                minimum: 0,
                maximum: 3,
                description: "The index of the right choice, from 0.",
              },
              point: {
                type: "string",
                description: "What the question tests, in two to six words.",
              },
              why: {
                type: "string",
                description: "One sentence on why the right choice is right.",
              },
            },
            required: ["question", "choices", "answer", "point", "why"],
          },
        },
      },
      required: ["questions"],
    },
  },
};

/** The language's name in English, for the model: "Dutch" for "nl". */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? "English";
  } catch {
    return "English";
  }
}

/** What the model is asked: the topic, what it covers and where it went wrong before. */
export function quizMessages(
  course: Course,
  topic: Topic,
  language: string,
): ChatMessage[] {
  const missed = topic.checks
    .filter((check) => check.note.trim())
    .slice(-4)
    .map((check) => `- ${check.source}: ${check.note.trim()}`);
  const facts = [
    `Course: ${course.title}`,
    `Topic: ${topic.title}`,
    ...(topic.lecture.trim() ? [`Taught in: ${topic.lecture.trim()}`] : []),
    ...(topic.covers.trim() ? [`It covers: ${topic.covers.trim()}`] : []),
    ...(topic.notes.trim() ? [`The student's notes:\n${topic.notes.trim()}`] : []),
    ...(missed.length > 0 ? [`Where it went wrong before:\n${missed.join("\n")}`] : []),
  ];
  return [
    {
      role: "system",
      content: [
        "You write short multiple-choice quizzes for a university student revising a topic before an exam.",
        `Write ${QUIZ_LENGTH} questions on the topic below, each with four choices and exactly one right answer.`,
        "Test understanding rather than wording: ask the student to apply, tell apart or explain. Keep each question and choice short, and make the wrong choices plausible.",
        "Go from easier to harder. When the student went wrong somewhere before, ask about that too.",
        `Write the questions in ${languageName(language)}.`,
        "Call write_quiz once with the whole quiz, and write nothing else.",
      ].join("\n"),
    },
    { role: "user", content: facts.join("\n") },
  ];
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

/** The questions of the model's reply: its call of write_quiz, or the same JSON as text. */
export function readQuiz(reply: AssistantReply): QuizQuestion[] {
  const call = reply.tool_calls?.find(
    (one) => one.function.name === QUIZ_TOOL.function.name,
  );
  const text = call
    ? call.function.arguments
    : (/\{[\s\S]*\}/.exec(reply.content)?.[0] ?? "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new QuizError();
  }
  const list = (parsed as { questions?: unknown })?.questions;
  if (!Array.isArray(list)) throw new QuizError();
  const questions = list.flatMap((entry: Record<string, unknown>) => {
    const choices = Array.isArray(entry?.choices) ? entry.choices.filter(isText) : [];
    const answer = Number(entry?.answer);
    if (
      !isText(entry?.question) ||
      choices.length < 2 ||
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= choices.length
    )
      return [];
    return [
      {
        question: entry.question.trim(),
        choices: choices.map((choice) => choice.trim()),
        answer,
        point: isText(entry.point) ? entry.point.trim() : "",
        why: isText(entry.why) ? entry.why.trim() : "",
      },
    ];
  });
  if (questions.length === 0) throw new QuizError();
  return questions.slice(0, QUIZ_LENGTH);
}

/** The model answered, but not with a quiz Outline can read. */
export class QuizError extends Error {
  constructor() {
    super("The quiz couldn't be read.");
    this.name = "QuizError";
  }
}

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

/** Asks the model for a quiz on a topic. */
export async function writeQuiz(
  send: SendTurn,
  course: Course,
  topic: Topic,
  language: string,
  signal?: AbortSignal,
): Promise<QuizQuestion[]> {
  const reply = await send(
    quizMessages(course, topic, language),
    [QUIZ_TOOL],
    () => {},
    signal,
  );
  return readQuiz(reply).map((question) => shuffled(question));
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

/** Why a quiz couldn't be written, for the person. */
export function quizProblem(error: unknown): string {
  if (error instanceof QuizError)
    return t("The assistant's quiz couldn't be read. Try again.");
  if (!(error instanceof AssistantError)) return t("The assistant stopped. Try again.");
  switch (error.code) {
    case "signed_out":
      return t("Sign in to your Scholarkit account to use Quiz me.");
    case "plus_needed":
      return t("Quiz me comes with Plus and Pro.");
    case "used_up":
      return t(
        "You've used all of this month's assistant on your plan. It starts again on the 1st.",
      );
    case "rate_limited":
      return t("Too many questions at once. Wait a moment.");
    case "too_long":
      return t(
        "This topic's notes are too long for a quiz. Shorten them and try again.",
      );
    case "offline":
      return t("The server can't be reached. Check your connection.");
    case "off":
    case "model_unavailable":
      return t("The assistant isn't available right now. Try again later.");
    default:
      return t("The assistant stopped. Try again.");
  }
}
