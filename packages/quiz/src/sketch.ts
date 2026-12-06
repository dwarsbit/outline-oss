// The sketch canvas's model: strokes in the board's own units (560 × 320), how each is drawn,
// what the eraser hits, and the picture of the board the marking call looks at.

import { getStroke } from "perfect-freehand";

export const BOARD = { width: 560, height: 320 };

export type Point = [x: number, y: number];

export type Stroke =
  | { tool: "pen"; points: Array<[x: number, y: number, pressure: number]> }
  | { tool: "line"; from: Point; to: Point }
  | { tool: "arrow"; from: Point; to: Point }
  | { tool: "dot"; at: Point }
  | { tool: "text"; at: Point; text: string };

export type Tool = Stroke["tool"] | "eraser";

/** The outline of a pen stroke as an SVG path, drawn filled. */
export function penPath(points: Array<[number, number, number]>): string {
  const outline = getStroke(points, {
    size: 3.2,
    thinning: 0.45,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: points.every(([, , pressure]) => pressure === 0.5),
  });
  if (outline.length < 2) return "";
  const [first, ...rest] = outline;
  let d = `M${first![0].toFixed(1)} ${first![1].toFixed(1)}`;
  for (let i = 0; i < rest.length; i++) {
    const [x, y] = rest[i]!;
    const [nx, ny] = rest[i + 1] ?? first!;
    d += `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** The head of an arrow from `from` to `to`, as a triangle's points. */
export function arrowHead(from: Point, to: Point, size = 11): string {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const side = (turn: number) =>
    `${(to[0] - size * Math.cos(angle + turn)).toFixed(1)},${(to[1] - size * Math.sin(angle + turn)).toFixed(1)}`;
  return `${to[0]},${to[1]} ${side(0.45)} ${side(-0.45)}`;
}

const near = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How far a point is from the segment a–b. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
    : 0;
  return near(p, [a[0] + t * dx, a[1] + t * dy]);
}

/** Text's rough box: 7 units a letter, 14 high, from its baseline start. */
const textBox = (stroke: Extract<Stroke, { tool: "text" }>) => ({
  x: stroke.at[0],
  y: stroke.at[1] - 12,
  w: stroke.text.length * 7,
  h: 16,
});

/** The last stroke within `reach` of a point, or -1. */
export function hitStroke(strokes: Stroke[], p: Point, reach = 8): number {
  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i]!;
    if (stroke.tool === "pen") {
      const pts = stroke.points;
      if (pts.length === 1 && near(p, [pts[0]![0], pts[0]![1]]) <= reach) return i;
      for (let j = 1; j < pts.length; j++) {
        const a = pts[j - 1]!;
        const b = pts[j]!;
        if (toSegment(p, [a[0], a[1]], [b[0], b[1]]) <= reach) return i;
      }
    } else if (stroke.tool === "line" || stroke.tool === "arrow") {
      if (toSegment(p, stroke.from, stroke.to) <= reach) return i;
    } else if (stroke.tool === "dot") {
      if (near(p, stroke.at) <= reach) return i;
    } else {
      const box = textBox(stroke);
      if (
        p[0] >= box.x - reach &&
        p[0] <= box.x + box.w + reach &&
        p[1] >= box.y - reach &&
        p[1] <= box.y + box.h + reach
      )
        return i;
    }
  }
  return -1;
}

/** SVG properties that make a drawing look as it does on screen, copied into its picture. */
const KEPT = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-opacity",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
  "visibility",
  "display",
];

/**
 * The board as a standalone SVG: each element carries its computed look, so the picture shows
 * the same colours and type without the page's CSS.
 */
export function standaloneSvg(board: SVGSVGElement, background: string): string {
  const copy = board.cloneNode(true) as SVGSVGElement;
  const from = [board, ...board.querySelectorAll("*")];
  const to = [copy, ...copy.querySelectorAll("*")];
  from.forEach((element, n) => {
    const style = getComputedStyle(element);
    const target = to[n] as SVGElement | undefined;
    if (!target?.style) return;
    for (const name of KEPT) {
      const value = style.getPropertyValue(name);
      if (value) target.style.setProperty(name, value);
    }
  });
  // Mermaid's <style> blocks rely on classes the picture keeps inline now.
  copy.querySelectorAll("style, foreignObject").forEach((element) => element.remove());
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(BOARD.width));
  copy.setAttribute("height", String(BOARD.height));
  const back = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  back.setAttribute("width", "100%");
  back.setAttribute("height", "100%");
  back.setAttribute("fill", background);
  copy.insertBefore(back, copy.firstChild);
  return new XMLSerializer().serializeToString(copy);
}

/** The board as a PNG data URL at twice its size, as the marking call gets it. */
export async function boardPng(board: SVGSVGElement): Promise<string> {
  const background = getComputedStyle(board).backgroundColor || "#ffffff";
  const svg = standaloneSvg(
    board,
    background === "rgba(0, 0, 0, 0)" || background === "transparent"
      ? "#ffffff"
      : background,
  );
  const image = new Image();
  image.decoding = "async";
  const loaded = new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("The sketch couldn't be drawn."));
  });
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await loaded;
  const canvas = document.createElement("canvas");
  canvas.width = BOARD.width * 2;
  canvas.height = BOARD.height * 2;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The sketch couldn't be drawn.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}
