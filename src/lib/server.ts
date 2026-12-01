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
  OutlineFeedResponse,
  OutlineImportRequest,
  OutlineImportResponse,
} from "@scholarkit/contracts";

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
