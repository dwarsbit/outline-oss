import type { QuizCanvas } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Minus,
  Pencil,
  Trash2,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useDiagram } from "../Diagram";
import { Axes, GraphMarks } from "../Graph";
import type { Box } from "../graph";
import {
  arrowHead,
  BOARD,
  boardPng,
  hitStroke,
  penPath,
  type Point,
  type Stroke,
  type Tool,
} from "../sketch";

const BOX: Box = { ...BOARD, left: 40, bottom: 30, top: 14, right: 18 };

const TOOLS: Array<{ tool: Tool; icon: LucideIcon }> = [
  { tool: "pen", icon: Pencil },
  { tool: "line", icon: Minus },
  { tool: "arrow", icon: ArrowUpRight },
  { tool: "dot", icon: Circle },
  { tool: "text", icon: Type },
  { tool: "eraser", icon: Eraser },
];

/** A tool's name, in words the translator sees. */
const toolName = (tool: Tool) =>
  ({
    pen: t("Pen"),
    line: t("Line"),
    arrow: t("Arrow"),
    dot: t("Dot"),
    text: t("Text"),
    eraser: t("Eraser"),
  })[tool];

/** A Mermaid diagram's SVG fitted into the board. */
const fitted = (svg: string) =>
  svg.replace(/^<svg([^>]*)>/, (_, attrs: string) => {
    const kept = attrs.replace(/\s(width|height|style|x|y)="[^"]*"/g, "");
    return `<svg${kept} x="8" y="8" width="${BOARD.width - 16}" height="${BOARD.height - 16}" preserveAspectRatio="xMidYMid meet">`;
  });

/** What the student draws on: a grid, axes, a graph or a diagram. */
function Background({ canvas }: { canvas: QuizCanvas }) {
  const diagram = useDiagram(canvas.kind === "diagram" ? canvas.mermaid : "");
  if (canvas.kind === "axes")
    return (
      <Axes
        graph={{
          x: { min: 0, max: 10, label: canvas.x },
          y: { min: 0, max: 10, label: canvas.y },
        }}
        box={BOX}
        numbers={false}
      />
    );
  if (canvas.kind === "graph")
    return (
      <>
        <Axes graph={canvas.graph} box={BOX} />
        <GraphMarks graph={canvas.graph} box={BOX} />
      </>
    );
  if (canvas.kind === "diagram")
    return diagram ? <g dangerouslySetInnerHTML={{ __html: fitted(diagram) }} /> : null;
  return (
    <g className="sk-quiz-dots">
      {Array.from({ length: Math.floor(BOARD.width / 20) - 1 }, (_, i) =>
        Array.from({ length: Math.floor(BOARD.height / 20) - 1 }, (_, j) => (
          <circle key={`${i}-${j}`} cx={(i + 1) * 20} cy={(j + 1) * 20} r={0.9} />
        )),
      )}
    </g>
  );
}

/** One stroke as SVG. */
export function StrokeView({ stroke }: { stroke: Stroke }) {
  switch (stroke.tool) {
    case "pen":
      return <path className="sk-quiz-ink" d={penPath(stroke.points)} />;
    case "line":
      return (
        <line
          className="sk-quiz-ink-line"
          x1={stroke.from[0]}
          y1={stroke.from[1]}
          x2={stroke.to[0]}
          y2={stroke.to[1]}
        />
      );
    case "arrow":
      return (
        <g>
          <line
            className="sk-quiz-ink-line"
            x1={stroke.from[0]}
            y1={stroke.from[1]}
            x2={stroke.to[0]}
            y2={stroke.to[1]}
          />
          <polygon className="sk-quiz-ink" points={arrowHead(stroke.from, stroke.to)} />
        </g>
      );
    case "dot":
      return (
        <circle className="sk-quiz-ink" cx={stroke.at[0]} cy={stroke.at[1]} r={4} />
      );
    case "text":
      return (
        <text className="sk-quiz-ink-text" x={stroke.at[0]} y={stroke.at[1]}>
          {stroke.text}
        </text>
      );
  }
}

/**
 * The sketch canvas: pen, line, dot, text and eraser over what the quiz master set behind. After
 * each change it makes the picture the marking call looks at.
 */
export function Sketch({
  canvas,
  strokes,
  onChange,
  disabled,
}: {
  canvas: QuizCanvas;
  strokes: Stroke[];
  onChange: (strokes: Stroke[], png: string) => void;
  disabled?: boolean;
}) {
  const board = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [drawing, setDrawing] = useState<Stroke | null>(null);
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [typing, setTyping] = useState<{ at: Point; text: string } | null>(null);
  const erasing = useRef(false);
  const latest = useRef(strokes);
  useLayoutEffect(() => {
    latest.current = strokes;
  });

  /** Keeps the strokes and makes the board's picture once they show. */
  const commit = (next: Stroke[]) => {
    const before = latest.current;
    setHistory((past) => [...past.slice(-49), before]);
    latest.current = next;
    onChange(next, "");
    requestAnimationFrame(() => {
      if (!board.current || next.length === 0) return;
      void boardPng(board.current)
        .then((png) => {
          if (latest.current === next) onChange(next, png);
        })
        .catch(() => {});
    });
  };

  // Escape drops a stroke in progress.
  useEffect(() => {
    if (!drawing) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setDrawing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawing]);

  const pointAt = (event: PointerEvent): Point => {
    const svg = board.current!;
    const matrix = svg.getScreenCTM();
    if (!matrix) return [0, 0];
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    return [
      Math.max(0, Math.min(BOARD.width, Math.round(p.x * 10) / 10)),
      Math.max(0, Math.min(BOARD.height, Math.round(p.y * 10) / 10)),
    ];
  };

  const erase = (p: Point) => {
    const hit = hitStroke(latest.current, p);
    if (hit >= 0) commit(latest.current.filter((_, n) => n !== hit));
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (disabled || event.button > 0) return;
    // No focus change or text selection from a press on the board: the text field keeps focus.
    event.preventDefault();
    const p = pointAt(event);
    if (typing) finishText();
    if (tool === "text") {
      setTyping({ at: p, text: "" });
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "eraser") {
      erasing.current = true;
      erase(p);
    } else if (tool === "pen")
      setDrawing({ tool: "pen", points: [[p[0], p[1], event.pressure || 0.5]] });
    else if (tool === "line" || tool === "arrow") setDrawing({ tool, from: p, to: p });
    else commit([...latest.current, { tool: "dot", at: p }]);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (erasing.current) {
      erase(pointAt(event));
      return;
    }
    if (!drawing) return;
    const p = pointAt(event);
    if (drawing.tool === "pen")
      setDrawing({
        ...drawing,
        points: [...drawing.points, [p[0], p[1], event.pressure || 0.5]],
      });
    else if (drawing.tool === "line" || drawing.tool === "arrow")
      setDrawing({ ...drawing, to: p });
  };

  const onPointerUp = () => {
    erasing.current = false;
    if (!drawing) return;
    const short =
      (drawing.tool === "line" || drawing.tool === "arrow") &&
      Math.hypot(drawing.to[0] - drawing.from[0], drawing.to[1] - drawing.from[1]) < 3;
    if (!short) commit([...latest.current, drawing]);
    setDrawing(null);
  };

  function finishText() {
    if (typing?.text.trim())
      commit([
        ...latest.current,
        { tool: "text", at: typing.at, text: typing.text.trim() },
      ]);
    setTyping(null);
  }

  const onTextKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") finishText();
    if (event.key === "Escape") setTyping(null);
  };

  const undo = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory((past) => past.slice(0, -1));
    latest.current = previous;
    onChange(previous, "");
    requestAnimationFrame(() => {
      if (!board.current || previous.length === 0) return;
      void boardPng(board.current)
        .then((png) => {
          if (latest.current === previous) onChange(previous, png);
        })
        .catch(() => {});
    });
  };

  return (
    <div className="sk-quiz-sketch">
      <div className="sk-quiz-tools" role="toolbar" aria-label={t("Drawing tools")}>
        {TOOLS.map(({ tool: one, icon: Icon }) => (
          <button
            key={one}
            type="button"
            className="sk-quiz-tool"
            aria-pressed={tool === one}
            title={toolName(one)}
            aria-label={toolName(one)}
            disabled={disabled}
            onClick={() => setTool(one)}
          >
            <Icon size={16} aria-hidden />
          </button>
        ))}
        <span className="sk-quiz-tool-sep" aria-hidden />
        <button
          type="button"
          className="sk-quiz-tool"
          title={t("Undo")}
          aria-label={t("Undo")}
          disabled={disabled || history.length === 0}
          onClick={undo}
        >
          <Undo2 size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="sk-quiz-tool"
          title={t("Clear the sketch")}
          aria-label={t("Clear the sketch")}
          disabled={disabled || strokes.length === 0}
          onClick={() => commit([])}
        >
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      <div className="sk-quiz-board-frame">
        <svg
          ref={board}
          className="sk-quiz-board"
          data-tool={tool}
          viewBox={`0 0 ${BOARD.width} ${BOARD.height}`}
          role="img"
          aria-label={t("Your sketch")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <Background canvas={canvas} />
          <g className="sk-quiz-strokes">
            {strokes.map((stroke, n) => (
              <StrokeView key={n} stroke={stroke} />
            ))}
            {drawing && <StrokeView stroke={drawing} />}
          </g>
        </svg>
        {typing && (
          <input
            className="sk-quiz-board-text"
            style={{
              left: `${(typing.at[0] / BOARD.width) * 100}%`,
              top: `${(typing.at[1] / BOARD.height) * 100}%`,
            }}
            aria-label={t("Text on the sketch")}
            placeholder={t("Type, then press Enter")}
            maxLength={60}
            autoFocus
            value={typing.text}
            onChange={(event) => setTyping({ ...typing, text: event.target.value })}
            onKeyDown={onTextKey}
            onBlur={finishText}
          />
        )}
      </div>
    </div>
  );
}
