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
  OutlineCalendarResponse,
  OutlineFeedResponse,
  OutlineImportRequest,
  OutlineImportResponse,
  OutlineDocumentRequest,
  OutlineDocumentResponse,
  OutlineReadingsRequest,
  OutlineNotesRequest,
  OutlineNotesResponse,
  OutlineReadingsResponse,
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
}

/** A degree's calendar feed, for Settings. */
export interface FeedControl {
  load(): Promise<OutlineFeedResponse>;
  save(lectures: boolean, reset?: boolean): Promise<OutlineFeedResponse>;
  remove(): Promise<OutlineFeedResponse>;
}

/** The feed of one degree on the server. */
export const feedControl = (server: OutlineServer, project: string): FeedControl => ({
  load: () => server.feed(project),
  save: (lectures, reset) => server.saveFeed(project, lectures, reset),
  remove: () => server.removeFeed(project),
});
