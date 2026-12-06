import type { QuizShow } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { ArrowUpRight, BookOpen, FileText } from "lucide-react";
import { Diagram } from "./Diagram";
import { Graph } from "./Graph";
import { Tex, TextWithMath } from "./Tex";

/** What the quiz master shows with a question: equations, graphs and diagrams. */
export function Show({ show }: { show: QuizShow[] }) {
  if (show.length === 0) return null;
  return (
    <div className="sk-quiz-show">
      {show.map((one, n) =>
        one.kind === "equation" ? (
          <div key={n} className="sk-quiz-given">
            <Tex latex={one.latex} display />
          </div>
        ) : one.kind === "graph" ? (
          <Graph key={n} graph={one.graph} />
        ) : (
          <Diagram key={n} mermaid={one.mermaid} />
        ),
      )}
    </div>
  );
}

/** The passage a question rests on, with where it is and a way to open it. */
export function Quote({
  quote,
  source,
  page,
  app,
  onOpen,
}: {
  quote: string;
  /** The source's name, as the app knows it. */
  source: string;
  page: number | null;
  app: "cursive" | "binder";
  onOpen?: () => void;
}) {
  const Icon = app === "binder" ? BookOpen : FileText;
  return (
    <blockquote className="sk-quiz-quote">
      <div className="sk-quiz-quote-source">
        <Icon size={13} aria-hidden />
        <span className="sk-quiz-grow">
          {page === null ? source : t("{source}, page {page}", { source, page })}
        </span>
        {onOpen && (
          <button type="button" className="sk-quiz-link" onClick={onOpen}>
            {app === "binder" ? t("Open in Binder") : t("Open in Cursive")}
            <ArrowUpRight size={12} aria-hidden />
          </button>
        )}
      </div>
      <em>
        “<TextWithMath text={quote} />”
      </em>
    </blockquote>
  );
}
