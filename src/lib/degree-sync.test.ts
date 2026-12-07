import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import type { Link } from "@scholarkit/editor/lib/link-sync";
import { newDoc, readPages, writeDocPage } from "@scholarkit/editor/lib/project-doc";
import type { ServerProject } from "@scholarkit/editor/lib/account";
import { syncAll, syncedStore, type DegreeServer, type LinkStore } from "./degree-sync";
import type { DegreeStore } from "./store";

/** The account: projects by id, each a document, speaking the two sync calls. */
function fakeAccount() {
  const docs = new Map<string, Y.Doc>();
  let online = true;
  let made = 0;
  const offline = () => {
    if (!online) throw new Error("offline");
  };
  const server: DegreeServer = {
    documentSync: async (id, stateVector) => {
      offline();
      const doc = docs.get(id)!;
      return {
        update: Y.encodeStateAsUpdate(doc, stateVector),
        stateVector: Y.encodeStateVector(doc),
      };
    },
    documentUpdate: async (id, update) => {
      offline();
      Y.applyUpdate(docs.get(id)!, update);
    },
    createProject: async (name) => {
      offline();
      const id = `p${++made}`;
      docs.set(id, newDoc());
      return { id, name, writable: true } as ServerProject;
    },
    project: async (id) => ({ id, name: id, writable: true }) as ServerProject,
  };
  return {
    server,
    docs,
    made: () => made,
    setOnline: (value: boolean) => (online = value),
  };
}

function memoryLinks(): LinkStore & { kept: Map<string, Link> } {
  const kept = new Map<string, Link>();
  return {
    kept,
    load: async (dir) => kept.get(dir) ?? null,
    save: async (dir, link) => void kept.set(dir, link),
  };
}

/** A degree's folder on this computer. */
function folder(
  pages: Record<string, string>,
): DegreeStore & { disk: Record<string, string> } {
  const disk = { ...pages };
  return {
    disk,
    place: "disk",
    load: async () => ({ ...disk }),
    subscribe: () => () => {},
    writePage: async (path, source) => void (disk[path] = source),
    remove: async (path) => void delete disk[path],
    saved: () => true,
    onSaved: () => () => {},
    close: () => {},
  };
}

describe("syncedStore", () => {
  it("makes the degree's project on first open and sends its pages", async () => {
    const { server, docs, made } = fakeAccount();
    const links = memoryLinks();
    const base = folder({ "Degree.md": "# Biology\n" });
    const store = syncedStore("/d/bio", "Biology", server, {
      base,
      links,
      waitMs: 1000,
    });
    expect(await store.load()).toEqual({ "Degree.md": "# Biology\n" });
    expect(made()).toBe(1);
    expect(links.kept.get("/d/bio")?.projectId).toBe("p1");
    expect(readPages(docs.get("p1")!)).toEqual({ "Degree.md": "# Biology\n" });
    expect(store.syncLine!().text).toBe("Saved and synced");
    store.close();

    // The next open keeps the same project.
    const again = syncedStore("/d/bio", "Biology", server, {
      base,
      links,
      waitMs: 1000,
    });
    await again.started();
    expect(made()).toBe(1);
    again.close();
  });

  it("opens on what changed in the account meanwhile", async () => {
    const { server, docs } = fakeAccount();
    const links = memoryLinks();
    const base = folder({ "Degree.md": "# Biology\n" });
    const first = syncedStore("/d/bio", "Biology", server, { base, links });
    await first.started();
    first.close();

    writeDocPage(docs.get("p1")!, "Year 1.md", "# Year 1\n");
    const store = syncedStore("/d/bio", "Biology", server, { base, links });
    expect(await store.load()).toEqual({
      "Degree.md": "# Biology\n",
      "Year 1.md": "# Year 1\n",
    });
    store.close();
  });

  it("opens from the folder and says so when the server can't be reached", async () => {
    const { server, setOnline } = fakeAccount();
    setOnline(false);
    const links = memoryLinks();
    const store = syncedStore("/d/bio", "Biology", server, {
      base: folder({ "Degree.md": "# Biology\n" }),
      links,
      waitMs: 1000,
    });
    expect(await store.load()).toEqual({ "Degree.md": "# Biology\n" });
    expect(store.syncLine!()).toEqual({
      text: "Saved. Not synced: the server can't be reached",
      warn: true,
    });
    expect(links.kept.size).toBe(0);
    store.close();
  });

  it("makes one project when a degree opens twice at once", async () => {
    const { server, made } = fakeAccount();
    const links = memoryLinks();
    const a = syncedStore("/d/bio", "Biology", server, { base: folder({}), links });
    const b = syncedStore("/d/bio", "Biology", server, { base: folder({}), links });
    await Promise.all([a.started(), b.started()]);
    expect(made()).toBe(1);
    a.close();
    b.close();
  });
});

describe("syncAll", () => {
  it("skips the open degree and stops when asked", async () => {
    const { server } = fakeAccount();
    let seen = 0;
    await syncAll(
      [
        { path: "/d/open", name: "Open" },
        { path: "/d/other", name: "Other" },
      ],
      server,
      { skip: "/d/open", stopped: () => seen++ > 0 },
    );
    expect(seen).toBe(2);
  });
});
