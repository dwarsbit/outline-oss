import type { QuizMasterKey } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useDiagram } from "../Diagram";
import { Place, Placer, Tray, type Placed } from "./Placer";

/** Where each gap of a drawn diagram is, over its frame: GAP1 is the first. */
export function gapBoxes(
  frame: HTMLElement,
  gaps: number,
): Array<CSSProperties | null> {
  // The places sit in the frame's parent, which they are positioned in.
  const origin = (frame.parentElement ?? frame).getBoundingClientRect();
  const texts = [...frame.querySelectorAll("text, tspan")];
  return Array.from({ length: gaps }, (_, n) => {
    const name = `GAP${n + 1}`;
    const text = texts.find(
      (one) => one.textContent?.trim() === name && !one.querySelector("tspan"),
    );
    if (!text) return null;
    // The gap's node: its shape if it has one, else the words.
    const node = text.closest(".node") ?? text.closest(".actor") ?? text;
    const shape = node.querySelector("rect, polygon, circle, ellipse, path") ?? text;
    (text as SVGElement).style.visibility = "hidden";
    const box = shape.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      top: box.top - origin.top,
      width: Math.max(box.width, 96),
      height: Math.max(box.height, 28),
    };
  });
}

/** Label: a diagram with gaps, and labels to drag into them. */
export function Label({
  mermaid,
  gaps,
  labels,
  placed,
  onChange,
  disabled,
  answer,
}: {
  mermaid: string;
  gaps: number;
  labels: string[];
  placed: Placed;
  onChange: (placed: Placed) => void;
  disabled?: boolean;
  /** After marking: the right label of each gap. */
  answer?: Extract<QuizMasterKey, { kind: "label" }>;
}) {
  const svg = useDiagram(mermaid);
  const frame = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Array<CSSProperties | null>>([]);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element || !svg) return;
    const measure = () => setBoxes(gapBoxes(element, gaps));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [svg, gaps]);

  const name = (n: number) => t("Gap {number}", { number: n + 1 });
  // Gaps the diagram doesn't show where they are go in a list under it.
  const loose = boxes.length ? boxes.flatMap((box, n) => (box ? [] : [n])) : [];

  return (
    <Placer cards={labels} placed={placed} onChange={onChange} disabled={disabled}>
      <div className="sk-quiz-figure sk-quiz-label">
        {svg === null ? (
          <div className="sk-quiz-loading">{t("Drawing the diagram…")}</div>
        ) : svg === "" ? (
          <div className="sk-quiz-loading">{t("This diagram can't be drawn.")}</div>
        ) : (
          <div
            ref={frame}
            className="sk-quiz-diagram"
            role="group"
            aria-label={t("A diagram")}
            // Mermaid's own output in strict mode.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
        {boxes.map((box, n) =>
          box ? (
            <Place
              key={n}
              at={n}
              name={name(n)}
              style={{ position: "absolute", ...box }}
              right={answer ? placed[n] === answer.placed[n] : undefined}
            />
          ) : null,
        )}
      </div>
      {loose.length > 0 && (
        <div className="sk-quiz-pairs">
          {loose.map((n) => (
            <div key={n} className="sk-quiz-pair">
              <span className="sk-quiz-pair-term">{name(n)}</span>
              <Place
                at={n}
                name={name(n)}
                right={answer ? placed[n] === answer.placed[n] : undefined}
              />
            </div>
          ))}
        </div>
      )}
      {!disabled && <Tray label={t("Labels")} />}
    </Placer>
  );
}
