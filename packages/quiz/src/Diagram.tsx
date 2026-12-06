import { t } from "@scholarkit/i18n";
import { useEffect, useState, type RefObject } from "react";
import { renderMermaid } from "./mermaid";

/** A Mermaid diagram as SVG markup: null while it loads, "" when it can't be drawn. */
export function useDiagram(text: string): string | null {
  const [drawn, setDrawn] = useState<{ text: string; svg: string } | null>(null);
  useEffect(() => {
    if (!text) return;
    let live = true;
    void renderMermaid(text).then((svg) => {
      if (live) setDrawn({ text, svg: svg ?? "" });
    });
    return () => {
      live = false;
    };
  }, [text]);
  return drawn?.text === text ? drawn.svg : null;
}

/** A diagram the quiz master shows. */
export function Diagram({
  mermaid,
  frame,
}: {
  mermaid: string;
  /** The element the SVG goes in, for a caller that places things over it. */
  frame?: RefObject<HTMLDivElement | null>;
}) {
  const svg = useDiagram(mermaid);
  if (svg === null)
    return (
      <div className="sk-quiz-figure sk-quiz-loading">{t("Drawing the diagram…")}</div>
    );
  if (svg === "")
    return (
      <div className="sk-quiz-figure sk-quiz-loading">
        {t("This diagram can't be drawn.")}
      </div>
    );
  return (
    <div
      ref={frame}
      className="sk-quiz-figure sk-quiz-diagram"
      role="group"
      aria-label={t("A diagram")}
      // Mermaid's own output in strict mode: it cleans labels and leaves out links and scripts.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
