import { invoke } from "@tauri-apps/api/core";
import {
  AccountServer,
  ServerError,
  type Answer,
  type Transport,
} from "@scholarkit/editor/lib/account";
import { toBase64 } from "@scholarkit/editor/lib/project-doc";
import { t } from "@scholarkit/i18n";
import type {
  BinderItemsStatusRequest,
  BinderItemsStatusResponse,
  MobileMinVersionResponse,
  OutlineCalendarResponse,
  OutlineWeekResponse,
  OutlineFeedResponse,
  OutlineImportRequest,
  OutlineImportResponse,
  OutlineDocumentRequest,
  OutlineDocumentResponse,
  OutlineReadingsRequest,
  OutlineNotesRequest,
  OutlineNotesResponse,
  OutlineReadingsResponse,
  OutlineQuizRequest,
  OutlineQuizResponse,
  OutlineQuizSourcesRequest,
  OutlineQuizSourcesResponse,
  QuizMasterAnswerRequest,
  QuizMasterAnswerResponse,
  QuizMasterAskRequest,
  QuizMasterAskResponse,
  QuizMasterPlanRequest,
  QuizMasterPlanResponse,
  NotesPage,
  ProjectProgress,
  ProjectsResponse,
} from "@scholarkit/contracts";
import type { AccountDocument } from "./documents";
import type { NotesPageRef } from "./year";

export {
  browserTransport,
  ServerError,
  type Account,
  type ServerProject,
} from "@scholarkit/editor/lib/account";

/**
 * The server as the desktop app reaches it: through the app, which adds
 * the account's token. The window never sees the token.
 */
export const desktopTransport: Transport = async (method, path, body) => {
  try {
    return await invoke<Answer>("server_request", {
      method,
      path,
      json: body && "json" in body ? JSON.stringify(body.json) : null,
      bytes: body && "bytes" in body ? toBase64(body.bytes) : null,
    });
  } catch (error) {
    throw new ServerError(
      0,
      "offline",
      typeof error === "string" ? error : String(error),
    );
  }
};

/**
 * The Scholarkit server: the account and its degrees (projects of the app
 * "outline"), in the browser and in the desktop app.
 */
export class OutlineServer extends AccountServer {
  constructor(send: Transport) {
    super(send, "outline", t("Sign in to your Scholarkit account first."));
  }

  /** The oldest phone app version the server still works with: GET /api/mobile/min-version. */
  async mobileMinVersion(): Promise<string> {
    const answer = await this.call<MobileMinVersionResponse>(
      "GET",
      "/api/mobile/min-version?app=outline",
    );
    return answer.min;
  }

  /**
   * Reads a course guide, a PDF or a link, with our model (Plus and Pro), or fetches a
   * calendar a link points to. It may take a minute or two.
   */
  importSyllabus(request: OutlineImportRequest): Promise<OutlineImportResponse> {
    return this.call("POST", "/api/outline/import", { json: request });
  }

  /** Adds readings to a binder of the account, or to a new one; looks up those with a DOI or ISBN. */
  addReadings(request: OutlineReadingsRequest): Promise<OutlineReadingsResponse> {
    return this.call("POST", "/api/outline/readings", { json: request });
  }

  /** Sets how far the reader is with Binder items, as when a linked reading is done. */
  setBinderStatus(
    items: BinderItemsStatusRequest["items"],
  ): Promise<BinderItemsStatusResponse> {
    return this.call("POST", "/api/binders/items/status", { json: { items } });
  }

  /** Start writing: the deadline's document in Cursive or Polemic, made in the account. */
  startDocument(request: OutlineDocumentRequest): Promise<OutlineDocumentResponse> {
    return this.call("POST", "/api/outline/documents", { json: request });
  }

  /** The account's Cursive and Polemic projects you can write in, newest first, to link one. */
  async writingProjects(): Promise<AccountDocument[]> {
    const list = await this.call<ProjectsResponse>("GET", "/api/projects?app=all");
    return list.projects.flatMap((project) =>
      (project.app === "cursive" || project.app === "polemic") && project.writable
        ? [
            {
              app: project.app,
              id: project.id,
              name: project.name,
              owner: project.role === "owner" ? null : project.owner.name,
              updatedAt: project.updatedAt,
            },
          ]
        : [],
    );
  }

  /** How far documents are: their words and when they were last edited. */
  async projectsProgress(projects: string[]): Promise<ProjectProgress[]> {
    const answer = await this.call<{ projects: ProjectProgress[] }>(
      "POST",
      "/api/projects/progress",
      { json: { projects } },
    );
    return answer.projects;
  }

  /** Take notes: a page for the lecture in the course's notes, made when there are none. */
  takeNotes(request: OutlineNotesRequest): Promise<OutlineNotesResponse> {
    return this.call("POST", "/api/outline/notes", { json: request });
  }

  /** Notes pages as they are now: title, words and the start of their text. */
  async readNotes(project: string, pages: NotesPageRef[]): Promise<NotesPage[]> {
    const answer = await this.call<{ pages: NotesPage[] }>(
      "POST",
      "/api/outline/notes/read",
      { json: { project, pages } },
    );
    return answer.pages;
  }

  /** Quiz me: what each source has on a topic, before the quiz (Plus and Pro). */
  quizSources(request: OutlineQuizSourcesRequest): Promise<OutlineQuizSourcesResponse> {
    return this.call("POST", "/api/outline/quiz/sources", { json: request });
  }

  /** Quiz me: questions on a topic from the sources picked, written by our model. */
  quiz(request: OutlineQuizRequest): Promise<OutlineQuizResponse> {
    return this.call("POST", "/api/outline/quiz", { json: request });
  }

  /** Quiz me's quiz master: writes a quiz and seals its answers into a token. */
  quizMasterPlan(request: QuizMasterPlanRequest): Promise<QuizMasterPlanResponse> {
    return this.call("POST", "/api/outline/quiz-master/plan", { json: request });
  }

  /** Quiz me's quiz master: marks answers. */
  quizMasterAnswer(
    request: QuizMasterAnswerRequest,
  ): Promise<QuizMasterAnswerResponse> {
    return this.call("POST", "/api/outline/quiz-master/answer", { json: request });
  }

  /** Quiz me's quiz master: answers a question about one question. */
  quizMasterAsk(request: QuizMasterAskRequest): Promise<QuizMasterAskResponse> {
    return this.call("POST", "/api/outline/quiz-master/ask", { json: request });
  }

  /** A learning platform's calendar, fetched by the server from its link. */
  async fetchCalendar(url: string): Promise<string> {
    const answer = await this.call<OutlineCalendarResponse>(
      "POST",
      "/api/outline/calendar",
      {
        json: { url },
      },
    );
    return answer.text;
  }

  /** A degree's calendar feed for the signed-in person, and whether the plan has it. */
  feed(project: string): Promise<OutlineFeedResponse> {
    return this.call("GET", `/api/outline/feed?${new URLSearchParams({ project })}`);
  }

  /** Turns the feed on or changes it; `reset` makes a new link and ends the old one. */
  saveFeed(
    project: string,
    lectures: boolean,
    reset = false,
  ): Promise<OutlineFeedResponse> {
    return this.call("POST", "/api/outline/feed", {
      json: { project, lectures, reset },
    });
  }

  /** Turns the feed off: its link stops working. */
  removeFeed(project: string): Promise<OutlineFeedResponse> {
    return this.call("DELETE", `/api/outline/feed?${new URLSearchParams({ project })}`);
  }

  /** Whether the degree's Monday email is on, and the address it goes to. */
  weekEmail(project: string): Promise<OutlineWeekResponse> {
    return this.call("GET", `/api/outline/week?${new URLSearchParams({ project })}`);
  }

  /** Switches the Monday email on, at 07:00 in this browser's time zone, or off. */
  saveWeekEmail(project: string, on: boolean): Promise<OutlineWeekResponse> {
    let timeZone = "UTC";
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      // Left as UTC.
    }
    return this.call("POST", "/api/outline/week", { json: { project, on, timeZone } });
  }
}

/** A degree's calendar feed, for Settings. */
export interface FeedControl {
  load(): Promise<OutlineFeedResponse>;
  save(lectures: boolean, reset?: boolean): Promise<OutlineFeedResponse>;
  remove(): Promise<OutlineFeedResponse>;
}

/** A degree's Monday email, for Settings. */
export interface WeekEmailControl {
  load(): Promise<OutlineWeekResponse>;
  save(on: boolean): Promise<OutlineWeekResponse>;
}

/** The Monday email of one degree on the server. */
export const weekEmailControl = (
  server: OutlineServer,
  project: string,
): WeekEmailControl => ({
  load: () => server.weekEmail(project),
  save: (on) => server.saveWeekEmail(project, on),
});

/** The feed of one degree on the server. */
export const feedControl = (server: OutlineServer, project: string): FeedControl => ({
  load: () => server.feed(project),
  save: (lectures, reset) => server.saveFeed(project, lectures, reset),
  remove: () => server.removeFeed(project),
});
