import { invoke } from "@tauri-apps/api/core";
import {
  folderSync,
  type Folder,
  type FolderSync,
  type Link,
  type SyncServer,
  type SyncState,
} from "@scholarkit/editor/lib/link-sync";
import type { ServerProject } from "@scholarkit/editor/lib/account";
import { t } from "@scholarkit/i18n";
import { desktopStore, whenSaved, type DegreeStore, type SyncLine } from "./store";

/**
 * A degree's folder that syncs with the Scholarkit account, as Cursive's and
 * Binder's folders do (`link-sync`): the folder stays the degree, and runs
 * send what changed in it and bring what changed on the phone or in the
 * browser. With sync on (Settings, Account), every degree opened while
 * signed in gets its project in the account, made on first open.
 */

/** What a sync needs of the account's server. */
export type DegreeServer = SyncServer & {
  createProject(name: string, source: "linked"): Promise<ServerProject>;
  project(id: string): Promise<ServerProject>;
};

/** Where links are kept: the app's data folder (`account_link.rs`). Tests keep them in memory. */
export interface LinkStore {
  load(dir: string): Promise<Link | null>;
  save(dir: string, link: Link): Promise<void>;
}

export const tauriLinks: LinkStore = {
  load: (dir) => invoke<Link | null>("link_load", { dir }),
  save: (dir, link) =>
    invoke<void>("link_save", { dir, projectId: link.projectId, state: link.state }),
};

const lines = (): Record<Exclude<SyncState["kind"], "error">, SyncLine> => ({
  syncing: { text: t("Saved. Syncing…") },
  synced: { text: t("Saved and synced"), done: true },
  offline: { text: t("Saved. Not synced: the server can't be reached"), warn: true },
  "signed-out": { text: t("Saved. Sign in to sync"), warn: true },
  gone: {
    text: t("Saved. Not synced: this study plan is no longer in your account"),
    warn: true,
  },
});

export function syncLine(state: SyncState): SyncLine {
  return state.kind === "error"
    ? {
        text: t("Saved. Not synced: {message}", { message: state.message }),
        warn: true,
      }
    : lines()[state.kind];
}

/** Folders whose project is being made, so two opens at once make one. */
const linking = new Map<string, Promise<Link>>();

/** Ties the folder to its project in the account: the one it has, or a new one. */
function linkOf(
  dir: string,
  name: string,
  server: DegreeServer,
  links: LinkStore,
): Promise<Link> {
  const pending = linking.get(dir);
  if (pending) return pending;
  const work = (async () => {
    const kept = await links.load(dir).catch(() => null);
    if (kept) return kept;
    const project = await server.createProject(name, "linked");
    const link = { projectId: project.id, state: "" };
    await links.save(dir, link);
    return link;
  })().finally(() => linking.delete(dir));
  linking.set(dir, work);
  return work;
}

/**
 * The degree in `dir`, syncing with the account. Before its first run has
 * ended (or five seconds passed) it doesn't load, so the window opens on
 * what the phone changed meanwhile. Without a connection the degree opens
 * from the folder and the next open tries again.
 */
export function syncedStore(
  dir: string,
  name: string,
  server: DegreeServer,
  {
    base = desktopStore(dir),
    links = tauriLinks,
    waitMs = 5_000,
  }: { base?: DegreeStore; links?: LinkStore; waitMs?: number } = {},
): DegreeStore & { sync(): FolderSync | null; started(): Promise<void> } {
  let sync: FolderSync | null = null;
  let line: SyncLine = lines().syncing;
  let closed = false;
  const lineListeners = new Set<() => void>();
  const changeListeners = new Set<(pages: Record<string, string>) => void>();
  const setLine = (next: SyncLine) => {
    line = next;
    lineListeners.forEach((listener) => listener());
  };

  const folder: Folder = {
    read: async () => {
      await whenSaved(base).catch(() => {});
      return base.load();
    },
    write: (path, source) => base.writePage(path, source),
    remove: (path) => base.remove(path),
  };

  const started = (async () => {
    let link: Link;
    try {
      link = await linkOf(dir, name, server, links);
    } catch {
      setLine(lines().offline);
      return;
    }
    if (closed) return;
    // A degree you can only read syncs one way. Unreachable, it is taken as yours.
    const info = await server.project(link.projectId).catch(() => null);
    if (closed) return;
    sync = folderSync({
      server,
      folder,
      link,
      writable: info?.writable ?? true,
      saveLink: (next) => links.save(dir, next),
    });
    sync.onState((state) => setLine(syncLine(state)));
    sync.onChanges(() => {
      void base
        .load()
        .then((pages) => changeListeners.forEach((listener) => listener(pages)));
    });
    await sync.run();
  })();

  const touched = (work: Promise<void>) =>
    work.then(() => {
      sync?.touch();
    });

  return {
    ...base,
    load: async () => {
      await Promise.race([started, new Promise((done) => setTimeout(done, waitMs))]);
      return base.load();
    },
    subscribe: (listener) => {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    writePage: (path, source) => touched(base.writePage(path, source)),
    remove: (path) => touched(base.remove(path)),
    syncLine: () => line,
    onSyncLine: (listener) => {
      lineListeners.add(listener);
      return () => lineListeners.delete(listener);
    },
    sync: () => sync,
    started: () => started,
    close: () => {
      closed = true;
      sync?.stop();
      base.close();
    },
  };
}

/**
 * Brings every degree on this computer into the account, one after another:
 * each gets its project and one run. The open degree is left to its window.
 */
export async function syncAll(
  degrees: { path: string; name: string }[],
  server: DegreeServer,
  { skip, stopped }: { skip?: string; stopped: () => boolean },
): Promise<void> {
  for (const degree of degrees) {
    if (stopped()) return;
    if (degree.path === skip) continue;
    const store = syncedStore(degree.path, degree.name, server);
    await store.started().catch(() => {});
    store.close();
  }
}
