// Mermaid, loaded only when a quiz has a diagram, in strict mode: no scripts, links or HTML labels.
// Labels are SVG text, so a diagram behind a sketch can be drawn into its picture.

type Mermaid = (typeof import("mermaid"))["default"];
let loading: Promise<Mermaid> | null = null;
let count = 0;

const load = () => (loading ??= import("mermaid").then((module) => module.default));

/** Whether the page is in dark mode, as the apps mark it. */
export const isDark = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark");

/** A diagram as SVG markup, or null when Mermaid can't read it. */
export async function renderMermaid(text: string): Promise<string | null> {
  if (!text.trim()) return null;
  const mermaid = await load();
  const id = `sk-quiz-diagram-${++count}`;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: isDark() ? "dark" : "neutral",
    fontFamily: "inherit",
    htmlLabels: false,
    flowchart: { htmlLabels: false, curve: "linear" },
    maxTextSize: 4000,
    maxEdges: 200,
  });
  try {
    const { svg } = await mermaid.render(id, text);
    return svg;
  } catch {
    return null;
  } finally {
    // A failed render leaves its error drawing in the page.
    document.getElementById(`d${id}`)?.remove();
    document.getElementById(id)?.remove();
  }
}
