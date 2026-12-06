import type { QuizGraph } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { useEffect, useId, useMemo, useState } from "react";
import {
  curvePath,
  curvesOf,
  GRAPH_BOX,
  scales,
  ticks,
  tickLabel,
  type Box,
  type Curve,
} from "./graph";

/** The curves of a graph, once Compute Engine has read them. */
function useCurves(latexes: string[]): Array<Curve | null> | null {
  const key = latexes.join("\n");
  const [curves, setCurves] = useState<{
    key: string;
    curves: Array<Curve | null>;
  } | null>(null);
  useEffect(() => {
    let live = true;
    void curvesOf(key ? key.split("\n") : []).then((found) => {
      if (live) setCurves({ key, curves: found });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return curves?.key === key ? curves.curves : null;
}

/** The axes of a graph: lines through 0 where 0 is shown, else along the edges, with numbers. */
export function Axes({
  graph,
  box = GRAPH_BOX,
  numbers = true,
}: {
  graph: Pick<QuizGraph, "x" | "y">;
  box?: Box;
  numbers?: boolean;
}) {
  const to = scales(graph, box);
  const x0 = to.x(graph.x.min <= 0 && graph.x.max >= 0 ? 0 : graph.x.min);
  const y0 = to.y(graph.y.min <= 0 && graph.y.max >= 0 ? 0 : graph.y.min);
  const right = box.width - box.right;
  const bottom = box.height - box.bottom;
  return (
    <g className="sk-quiz-axes">
      {numbers &&
        ticks(graph.x.min, graph.x.max).map((x) => (
          <g key={`x${x}`}>
            <line
              className="sk-quiz-grid"
              x1={to.x(x)}
              x2={to.x(x)}
              y1={box.top}
              y2={bottom}
            />
            <text
              className="sk-quiz-tick"
              x={to.x(x)}
              y={bottom + 14}
              textAnchor="middle"
            >
              {tickLabel(x)}
            </text>
          </g>
        ))}
      {numbers &&
        ticks(graph.y.min, graph.y.max).map((y) => (
          <g key={`y${y}`}>
            <line
              className="sk-quiz-grid"
              x1={box.left}
              x2={right}
              y1={to.y(y)}
              y2={to.y(y)}
            />
            <text
              className="sk-quiz-tick"
              x={box.left - 6}
              y={to.y(y) + 4}
              textAnchor="end"
            >
              {tickLabel(y)}
            </text>
          </g>
        ))}
      <line className="sk-quiz-axis" x1={box.left} x2={right} y1={y0} y2={y0} />
      <line className="sk-quiz-axis" x1={x0} x2={x0} y1={box.top} y2={bottom} />
      <path className="sk-quiz-arrow" d={`M${right} ${y0}l-7 -3.5v7z`} />
      <path className="sk-quiz-arrow" d={`M${x0} ${box.top}l-3.5 7h7z`} />
      {graph.x.label && (
        <text
          className="sk-quiz-axis-label"
          x={right}
          y={box.height - 4}
          textAnchor="end"
        >
          {graph.x.label}
        </text>
      )}
      {graph.y.label && (
        <text
          className="sk-quiz-axis-label"
          x={-box.top}
          y={12}
          transform="rotate(-90)"
          textAnchor="end"
        >
          {graph.y.label}
        </text>
      )}
    </g>
  );
}

/** The curves and points of a graph, inside its axes. */
export function GraphMarks({
  graph,
  box = GRAPH_BOX,
}: {
  graph: QuizGraph;
  box?: Box;
}) {
  const curves = useCurves(graph.curves.map((curve) => curve.latex));
  const clip = `sk-quiz-plot-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const to = scales(graph, box);
  const paths = useMemo(
    () => (curves ?? []).map((curve) => (curve ? curvePath(curve, graph, box) : "")),
    [curves, graph, box],
  );
  const inside = (x: number, y: number) =>
    x >= graph.x.min && x <= graph.x.max && y >= graph.y.min && y <= graph.y.max;
  return (
    <g>
      <clipPath id={clip}>
        <rect
          x={box.left}
          y={box.top}
          width={box.width - box.left - box.right}
          height={box.height - box.top - box.bottom}
        />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {paths.map((d, n) =>
          d ? (
            <path key={n} className={`sk-quiz-curve sk-quiz-curve-${n % 4}`} d={d} />
          ) : null,
        )}
      </g>
      {graph.curves.map((curve, n) => {
        if (!curve.label || !paths[n]) return null;
        const last = /([\d.]+) ([\d.]+)$/.exec(paths[n]!);
        if (!last) return null;
        return (
          <text
            key={n}
            className={`sk-quiz-curve-label sk-quiz-curve-${n % 4}`}
            x={Math.min(Number(last[1]) - 4, box.width - box.right - 4)}
            y={Math.max(Number(last[2]) - 6, box.top + 10)}
            textAnchor="end"
          >
            {curve.label}
          </text>
        );
      })}
      {graph.points
        .filter((point) => inside(point.x, point.y))
        .map((point, n) => (
          <g key={n}>
            <circle
              className="sk-quiz-point"
              cx={to.x(point.x)}
              cy={to.y(point.y)}
              r={3.5}
            />
            {point.label && (
              <text
                className="sk-quiz-point-label"
                x={to.x(point.x) + 6}
                y={to.y(point.y) - 6}
              >
                {point.label}
              </text>
            )}
          </g>
        ))}
    </g>
  );
}

/** A graph the quiz master shows. */
export function Graph({ graph }: { graph: QuizGraph }) {
  const box = GRAPH_BOX;
  return (
    <figure className="sk-quiz-figure">
      <svg
        className="sk-quiz-graph"
        viewBox={`0 0 ${box.width} ${box.height}`}
        role="img"
        aria-label={t("A graph")}
      >
        <Axes graph={graph} box={box} />
        <GraphMarks graph={graph} box={box} />
      </svg>
    </figure>
  );
}
