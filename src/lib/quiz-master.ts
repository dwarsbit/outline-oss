import { msg, t } from "@scholarkit/i18n";
import {
  quizKinds,
  quizSubjects,
  type QuizKind,
  type QuizMasterAnswer,
  type QuizMasterPart,
  type QuizMasterQuestion,
  type QuizMasterResult,
  type QuizSubject,
  type QuizVerdict,
} from "@scholarkit/contracts";
import { confidenceOf, covers, nextExam } from "./audit";
import { QUIZ_SOURCE, quizCandidates, quizTopic, type QuizCandidate } from "./quiz";
import type { Check, Course, Day, Deadline, Topic } from "./year";

/**
 * Quiz me's quiz master (Plus and Pro): the server writes a quiz of about 12 questions over three
 * levels and keeps their answers; the app asks them one at a time, picking the next by how it
 * is going, sends each answer to be marked, and saves the result as checks of the topics
 * (POST /api/outline/quiz-master/plan, /answer and /ask).
 */

/** How a quiz runs: practice, an exam rehearsal, or the quick check Quiz me always had. */
export type QuizStyle = "practice" | "exam" | "quick";

/** How many questions practice asks, of the plan's 12. */
export const PRACTICE_LENGTH = 8;
/** How long an exam rehearsal takes. */
export const EXAM_MINUTES = 30;
/** How many questions about one question the quiz master answers. */
export const ASKS_PER_QUESTION = 3;
/** The most topics an exam rehearsal mixes, and sources it reads of each. */
export const EXAM_TOPICS = 8;
export const EXAM_SOURCES = 3;

/** The subject packs, by what a person would call them (translate with `t()` where shown). */
export const SUBJECT_LABELS: Record<QuizSubject, string> = {
  maths: msg("Maths and statistics"),
  physics: msg("Physics and engineering"),
  chemistry: msg("Chemistry"),
  biology: msg("Biology and medicine"),
  social: msg("Psychology and social sciences"),
  economics: msg("Economics and business"),
  law: msg("Law"),
  humanities: msg("Humanities and languages"),
  general: msg("Other"),
};

export const SUBJECTS: readonly QuizSubject[] = quizSubjects;

/** The kinds a person can answer here: no sketches without a pen, mouse or trackpad. */
export function answerableKinds(
  fine = typeof matchMedia === "function" && matchMedia("(any-pointer: fine)").matches,
): QuizKind[] {
  return quizKinds.filter((kind) => kind !== "sketch" || fine);
}

/** The exam a topic is for: the one it names, or else the course's next. Null for none. */
export function examFor(course: Course, topic: Topic, today: Day): Deadline | null {
  const named = topic.for.trim().toLowerCase();
  const exams = course.deadlines
    .filter((one) => one.kind === "exam" && covers(one, topic))
    .sort((a, b) => a.due.localeCompare(b.due));
  if (named)
    return exams.find((one) => one.title.trim().toLowerCase() === named) ?? null;
  const next = nextExam(course, today);
  return next && covers(next, topic) ? next : (exams.at(-1) ?? null);
}

/** The topics an exam rehearsal mixes: those the exam covers, this one first, the weakest next. */
export function examTopics(course: Course, exam: Deadline, topic: Topic): Topic[] {
  const others = course.topics
    .filter((one) => one.id !== topic.id && covers(exam, one))
    .map((one) => ({ one, value: confidenceOf(one) }))
    .sort(
      (a, b) =>
        (a.value.rating ? a.value.value : -1) - (b.value.rating ? b.value.value : -1),
    )
    .map(({ one }) => one);
  return [topic, ...others].slice(0, EXAM_TOPICS);
}

/** An exam rehearsal's parts: each topic with our pick of its notes and readings. */
export function examMaterial(
  course: Course,
  topics: Topic[],
): { parts: QuizMasterPart[]; sources: QuizCandidate[][] } {
  const sources = topics.map((topic) =>
    quizCandidates(course, topic)
      .filter((one) => one.picked)
      .slice(0, EXAM_SOURCES),
  );
  return {
    parts: topics.map((topic, n) => ({
      topic: quizTopic(course, topic),
      sources: sources[n].map((one) => one.source),
    })),
    sources,
  };
}

/** The course's marked work, by name: its deadlines and exercises. The quiz master won't do it. */
export function markedWork(course: Course): string[] {
  const names = [
    ...course.deadlines.map((one) => one.title),
    ...course.items.filter((one) => one.kind === "exercise").map((one) => one.title),
  ]
    .map((name) => name.trim().slice(0, 200))
    .filter(Boolean);
  return [...new Set(names)].slice(0, 40);
}

/** The level practice starts at: harder for a topic that has gone well. */
export function startLevel(topic: Topic): number {
  const { rating } = confidenceOf(topic);
  return rating === "solid" || rating === "fairly-sure" ? 2 : 1;
}

/** The level after an answer: up after a right one, down after a wrong one. */
export const nextLevel = (level: number, verdict: QuizVerdict) =>
  Math.min(
    3,
    Math.max(1, level + (verdict === "right" ? 1 : verdict === "wrong" ? -1 : 0)),
  );

/**
 * The next practice question: one not asked yet at the level, or the nearest level to it, of
 * another kind than the last where there is one. Null when none is left.
 */
export function nextQuestion(
  questions: QuizMasterQuestion[],
  asked: string[],
  level: number,
): QuizMasterQuestion | null {
  const left = questions.filter((one) => !asked.includes(one.id));
  if (left.length === 0) return null;
  const last = questions.find((one) => one.id === asked.at(-1));
  const nearest = Math.min(...left.map((one) => Math.abs(one.level - level)));
  const near = left.filter((one) => Math.abs(one.level - level) === nearest);
  // Below the level before above it, when both are as near.
  const lower = near.filter((one) => one.level <= level);
  const pool = lower.length > 0 ? lower : near;
  return pool.find((one) => one.kind !== last?.kind) ?? pool[0];
}

/** How a question went: its mark, and whether it took a second try. */
export interface Asked {
  question: QuizMasterQuestion;
  answer: QuizMasterAnswer | null;
  result: QuizMasterResult | null;
  /** Right only on the second try: counts as partly. */
  second: boolean;
}

/** The verdict that counts: a second try that gets it right counts as partly. */
export function verdictOf(asked: Asked): QuizVerdict {
  if (!asked.result) return "wrong";
  if (asked.second && asked.result.verdict === "right") return "partly";
  return asked.result.verdict;
}

/** A quiz's score: right, partly and how many. */
export function scoreOf(asked: Asked[]) {
  const verdicts = asked.map(verdictOf);
  return {
    right: verdicts.filter((one) => one === "right").length,
    partly: verdicts.filter((one) => one === "partly").length,
    total: asked.length,
  };
}

/** The checks a quiz adds: one for each topic it asked about, its score and what was missed. */
export function quizMasterChecks(
  asked: Asked[],
  topics: Topic[],
  today: Day,
): Array<{ topic: string; check: Check }> {
  return topics.flatMap((topic, part) => {
    const mine = asked.filter((one) => one.question.part === part);
    if (mine.length === 0) return [];
    const missed = mine.filter((one) => verdictOf(one) !== "right");
    const points = [
      ...new Set(missed.map((one) => one.question.point.trim()).filter(Boolean)),
    ];
    const { right } = scoreOf(mine);
    return [
      {
        topic: topic.id,
        check: {
          on: today,
          source: QUIZ_SOURCE,
          score: { done: right, total: mine.length },
          rating: null,
          note:
            points.length > 0
              ? t("Missed: {points}", { points: points.join(", ") })
              : "",
        },
      },
    ];
  });
}

/** A topic as it is once a check is added: for Practice what I missed, and the new confidence. */
export const withCheck = (topic: Topic, check: Check): Topic => ({
  ...topic,
  checks: [...topic.checks, check],
});

/** Time left as people read it: "12:05". */
export function clock(seconds: number): string {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}
