// Plotting a quiz graph: the model gives functions of x in LaTeX; Compute Engine turns each into a
// function (never `eval` of the model's text), and the curve is sampled into an SVG path.

import type { QuizGraph } from "@scholarkit/contracts";

export type Curve = (x: number) => number;

export interface Box {
  width: number;
  height: number;
  /** Room left for the axis labels and numbers. */
  left: number;
  bottom: number;
  top: number;
  right: number;
}

export const GRAPH_BOX: Box = {
  width: 560,
  height: 320,
  left: 44,
  bottom: 34,
  top: 14,
  right: 18,
};

type Engine = typeof import("@cortex-js/compute-engine");
let engine: Promise<Engine> | null = null;

/** Compute Engine, loaded the first time a graph needs it. */
const loadEngine = () => (engine ??= import("@cortex-js/compute-engine"));

/** "y = …" or "f(x) = …" without its left side. */
export function rightSide(latex: string): string {
  const match =
    /^\s*(?:y|[a-zA-Z]\s*\\left\(\s*x\s*\\right\)|[a-zA-Z]\s*\(\s*x\s*\))\s*=(.+)$/.exec(
      latex,
    );
  return (match ? match[1]! : latex).trim();
}

/** Each curve as a function of x, or null when it isn't one. */
export async function curvesOf(latexes: string[]): Promise<Array<Curve | null>> {
  if (latexes.length === 0) return [];
  const { ComputeEngine, compile } = await loadEngine();
  const ce = new ComputeEngine();
  return latexes.map((latex) => {
    try {
      const expr = ce.parse(rightSide(latex));
      if (!expr.isValid || expr.unknowns.some((name) => name !== "x")) return null;
      const compiled = compile(expr);
      if (!compiled.success || typeof compiled.run !== "function") return null;
      const run = compiled.run as (vars: Record<string, number>) => unknown;
      return (x: number) => {
        const y = run({ x });
        return typeof y === "number" ? y : Number.NaN;
      };
    } catch {
      return null;
    }
  });
}

/** Where a value lands on the box. */
export function scales(graph: Pick<QuizGraph, "x" | "y">, box: Box = GRAPH_BOX) {
  const w = box.width - box.left - box.right;
  const h = box.height - box.top - box.bottom;
  const spanX = graph.x.max - graph.x.min || 1;
  const spanY = graph.y.max - graph.y.min || 1;
  return {
    x: (x: number) => box.left + ((x - graph.x.min) / spanX) * w,
    y: (y: number) => box.top + (1 - (y - graph.y.min) / spanY) * h,
  };
}

/**
 * The SVG path of a curve: sampled across the x axis, broken where it has no value, leaves the
 * plot by far, or jumps (as 1/x does at 0).
 */
export function curvePath(
  curve: Curve,
  graph: Pick<QuizGraph, "x" | "y">,
  box: Box = GRAPH_BOX,
  samples = 400,
): string {
  const to = scales(graph, box);
  const spanY = graph.y.max - graph.y.min || 1;
  const low = graph.y.min - spanY * 2;
  const high = graph.y.max + spanY * 2;
  let d = "";
  let previous: number | null = null;
  for (let i = 0; i <= samples; i++) {
    const x = graph.x.min + ((graph.x.max - graph.x.min) * i) / samples;
    const y = curve(x);
    if (!Number.isFinite(y) || y < low || y > high) {
      previous = null;
      continue;
    }
    const jump = previous !== null && Math.abs(y - previous) > spanY;
    d += `${previous === null || jump ? "M" : "L"}${to.x(x).toFixed(1)} ${to.y(y).toFixed(1)}`;
    previous = y;
  }
  return d;
}

/** About `count` round numbers between min and max for an axis. */
export function ticks(min: number, max: number, count = 6): number[] {
  const span = max - min;
  if (!(span > 0) || !Number.isFinite(span)) return [];
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10]
    .map((one) => one * power)
    .find((one) => one >= rough)!;
  const first = Math.ceil(min / step) * step;
  const found: number[] = [];
  for (let at = first; at <= max + step * 1e-9; at += step) {
    found.push(Math.abs(at) < step * 1e-9 ? 0 : Number(at.toPrecision(12)));
  }
  return found;
}

/** A tick's number as people write it: 0.5, 2, 1000, 1.5e6. */
export function tickLabel(value: number): string {
  if (value !== 0 && (Math.abs(value) >= 1e5 || Math.abs(value) < 1e-3))
    return value.toExponential(1).replace("e+", "e");
  return String(Number(value.toPrecision(6)));
}
