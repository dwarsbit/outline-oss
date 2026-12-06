import katex from "katex";
import { useMemo } from "react";

/** LaTeX as HTML: KaTeX without trust, so no links, classes or styles from the model. */
export function texHtml(latex: string, display = false): string | null {
  try {
    return katex.renderToString(latex, {
      displayMode: display,
      throwOnError: true,
      trust: false,
      strict: "ignore",
      maxSize: 20,
      maxExpand: 200,
      output: "htmlAndMathml",
    });
  } catch {
    return null;
  }
}

/** An equation; LaTeX that doesn't render shows as written. */
export function Tex({ latex, display = false }: { latex: string; display?: boolean }) {
  const html = useMemo(() => texHtml(latex, display), [latex, display]);
  if (html === null) return <code className="sk-quiz-tex-raw">{latex}</code>;
  return (
    <span
      className={display ? "sk-quiz-tex sk-quiz-tex-display" : "sk-quiz-tex"}
      // KaTeX output with trust off: its own markup only.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Text with inline maths between `$…$` or `\(…\)`, as the model writes it in prompts, hints and
 * notes. A lone dollar, as in a price, stays text.
 */
export function TextWithMath({ text }: { text: string }) {
  const parts = useMemo(() => splitMath(text), [text]);
  return (
    <>
      {parts.map((part, n) =>
        part.math ? (
          <Tex key={n} latex={part.text} />
        ) : (
          <span key={n}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function splitMath(text: string): Array<{ math: boolean; text: string }> {
  const parts: Array<{ math: boolean; text: string }> = [];
  const pattern = /\\\((.+?)\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$/g;
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const latex = match[1] ?? match[2] ?? "";
    // "$5 and $10" is money, not maths.
    if (match[2] && /^\d+([.,]\d+)?\s/.test(latex)) continue;
    if (match.index > at)
      parts.push({ math: false, text: text.slice(at, match.index) });
    parts.push({ math: true, text: latex });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ math: false, text: text.slice(at) });
  return parts;
}
