import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  OutlineDocumentRequest,
  OutlineDocumentResponse,
  ProjectProgress,
} from "@scholarkit/contracts";
import type { Course, Deadline, DocumentRef } from "./year";

/**
 * Start writing: a deadline's work as a document in Cursive or Polemic, in the account. A
 * deadline keeps its document (`Document` in docs/format.md), and Outline asks the server
 * how far it is (POST /api/projects/progress), as it asks Binder how far a reading is. The
 * browser and the desktop app hand over their server once someone is signed in; without
 * it, Outline doesn't offer Start writing.
 */
export interface DocumentSource {
  /** Makes the deadline's document in the account. */
  start(request: OutlineDocumentRequest): Promise<OutlineDocumentResponse>;
  /** The account's documents in Cursive and Polemic, to link one. */
  list(): Promise<AccountDocument[]>;
  progress(projects: string[]): Promise<ProjectProgress[]>;
  /** Opens a document in its app, in the browser. */
  open(ref: DocumentRef): void;
}

/** A document of the account, to link. */
export interface AccountDocument {
  app: DocumentRef["app"];
  id: string;
  name: string;
  /** Whose it is, when someone shared it. */
  owner: string | null;
  updatedAt: string;
}

let source: DocumentSource | null = null;
const listeners = new Set<() => void>();

export function setDocumentSource(next: DocumentSource | null) {
  source = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Where documents are made and read, while someone is signed in. */
export const useDocumentSource = () =>
  useSyncExternalStore(
    subscribe,
    () => source,
    () => source,
  );

/** A document's page on the Scholarkit server, as its app's address has it. */
export const documentAddress = (ref: DocumentRef) =>
  `/${ref.app}/projects/${encodeURIComponent(ref.project)}`;

/** The server's projects, made into the documents Outline can link. */
interface ServerLike {
  startDocument(request: OutlineDocumentRequest): Promise<OutlineDocumentResponse>;
  writingProjects(): Promise<AccountDocument[]>;
  projectsProgress(projects: string[]): Promise<ProjectProgress[]>;
}

/** Documents through the app's server; `openPage` opens one of its pages in the browser. */
export const serverDocumentSource = (
  server: ServerLike,
  openPage: (path: string) => void,
): DocumentSource => ({
  start: (request) => server.startDocument(request),
  list: () => server.writingProjects(),
  progress: (projects) => server.projectsProgress(projects),
  open: (ref) => openPage(documentAddress(ref)),
});

/**
 * The most words a deadline's length asks for: "2,500 to 3,000 words" is 3,000, "max 1500
 * words" 1,500. Null when it names no words, as "10 slides".
 */
export function wordTarget(length: string): number | null {
  if (!/\bwords?\b/i.test(length)) return null;
  const numbers = [...length.matchAll(/\d{1,3}(?:[,.\s]\d{3})+|\d+/g)]
    .map((found) => Number(found[0].replace(/[,.\s]/g, "")))
    .filter((n) => n >= 50 && n <= 200_000);
  return numbers.length ? Math.max(...numbers) : null;
}

/** Every document the degree's deadlines link to, each once. */
export function linkedDocuments(courses: Course[]): string[] {
  const found = new Set<string>();
  for (const course of courses)
    for (const deadline of course.deadlines)
      if (deadline.document) found.add(deadline.document.project);
  return [...found].sort();
}

/** How often progress is asked for again while the window is open. */
const RECHECK_MS = 5 * 60_000;

/**
 * How far the linked documents are, by project id: asked when the links change, when the
 * window comes back and every few minutes. Empty while nobody is signed in.
 */
export function useDocumentStates(courses: Course[]): Map<string, ProjectProgress> {
  const source = useDocumentSource();
  const wanted = linkedDocuments(courses).join(" ");
  const [states, setStates] = useState<{
    for: string;
    map: Map<string, ProjectProgress>;
  }>({ for: "", map: new Map() });

  useEffect(() => {
    if (!source || !wanted) return;
    let current = true;
    const asked = wanted.split(" ");
    const check = () =>
      // 50 at a time, as the server takes them.
      Promise.all(
        Array.from({ length: Math.ceil(asked.length / 50) }, (_, n) =>
          source.progress(asked.slice(n * 50, n * 50 + 50)),
        ),
      ).then(
        (found) => {
          if (!current) return;
          setStates({
            for: wanted,
            map: new Map(found.flat().map((one) => [one.id, one])),
          });
        },
        () => {
          // Offline or signed out: the documents show no progress until the next check.
        },
      );
    void check();
    const timer = setInterval(check, RECHECK_MS);
    const onFocus = () => void check();
    window.addEventListener("focus", onFocus);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [source, wanted]);

  return source && states.for === wanted ? states.map : EMPTY;
}

const EMPTY = new Map<string, ProjectProgress>();

/** The progress, for the rows that show it. */
export const DocumentStates = createContext<Map<string, ProjectProgress>>(EMPTY);

/** How far a deadline's document is: null without one, or before the server answered. */
export function useDocumentState(deadline: Deadline): ProjectProgress | null {
  const states = useContext(DocumentStates);
  return deadline.document ? (states.get(deadline.document.project) ?? null) : null;
}
