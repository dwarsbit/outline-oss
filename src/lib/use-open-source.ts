import { openInBinder } from "./binder-links";
import { useDocumentSource } from "./documents";
import type { QuizCandidate } from "./quiz";

/** Opens where a question comes from: the notes page in Cursive, or the reading in Binder. */
export function useOpenSource() {
  const documents = useDocumentSource();
  return (source: QuizCandidate) => {
    if (source.kind === "reading") openInBinder(source.binder);
    else documents?.openPage(source.source.project, source.source.path ?? "");
  };
}
