import { t } from "@scholarkit/i18n";
import { useEffect, useRef, useState } from "react";
import { Tex } from "../Tex";

type Field = HTMLElement & {
  value: string;
  insert: (
    latex: string,
    options?: { focus?: boolean; selectionMode?: string },
  ) => boolean;
  executeCommand: (command: string) => boolean;
  readOnly: boolean;
  placeholder: string;
};

type MathLive = typeof import("mathlive");
let loading: Promise<MathLive> | null = null;

/** MathLive, loaded the first time an equation is asked for, with its fonts from our CSS. */
const loadMathLive = () =>
  (loading ??= import("mathlive").then((module) => {
    module.MathfieldElement.fontsDirectory = null;
    module.MathfieldElement.soundsDirectory = null;
    return module;
  }));

/** The keys under the field: what is hard to type. */
const KEYS: Array<{ insert: string; show: string; name: string }> = [
  { insert: "\\frac{#@}{#?}", show: "\\frac{a}{b}", name: "Fraction" },
  { insert: "#@^{#?}", show: "x^n", name: "Power" },
  { insert: "#@_{#?}", show: "x_n", name: "Subscript" },
  { insert: "\\sqrt{#0}", show: "\\sqrt{x}", name: "Square root" },
  { insert: "\\cdot", show: "\\cdot", name: "Times" },
  { insert: "\\pm", show: "\\pm", name: "Plus or minus" },
  { insert: "\\pi", show: "\\pi", name: "Pi" },
  { insert: "\\theta", show: "\\theta", name: "Theta" },
  { insert: "\\alpha", show: "\\alpha", name: "Alpha" },
  { insert: "\\Delta", show: "\\Delta", name: "Delta" },
  { insert: "\\sigma", show: "\\sigma", name: "Sigma" },
  { insert: "\\mu", show: "\\mu", name: "Mu" },
];

/** A key's name, in words the translator sees. */
const keyName = (name: string) =>
  ({
    Fraction: t("Fraction"),
    Power: t("Power"),
    Subscript: t("Subscript"),
    "Square root": t("Square root"),
    Times: t("Times"),
    "Plus or minus": t("Plus or minus"),
    Pi: t("Pi"),
    Theta: t("Theta"),
    Alpha: t("Alpha"),
    Delta: t("Delta"),
    Sigma: t("Sigma"),
    Mu: t("Mu"),
  })[name] ?? name;

/** Equation: typed in a math field, with keys for fractions, roots and Greek letters. */
export function Equation({
  latex,
  onChange,
  disabled,
}: {
  latex: string;
  onChange: (latex: string) => void;
  disabled?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<Field | null>(null);
  const [ready, setReady] = useState(false);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  useEffect(() => {
    let live = true;
    void loadMathLive().then(() => {
      if (!live || !host.current) return;
      const element = document.createElement("math-field") as Field;
      element.className = "sk-quiz-math";
      element.setAttribute("aria-label", t("Your equation"));
      element.setAttribute("math-virtual-keyboard-policy", "auto");
      element.value = latex;
      element.addEventListener("input", () => change.current(element.value));
      host.current.replaceChildren(element);
      field.current = element;
      setReady(true);
    });
    return () => {
      live = false;
      field.current?.remove();
      field.current = null;
    };
    // The field keeps its own value once made; `latex` only seeds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (field.current) field.current.readOnly = Boolean(disabled);
  }, [disabled, ready]);

  return (
    <div className="sk-quiz-equation">
      {/* The field goes in here, outside React's own children. */}
      <div ref={host} className="sk-quiz-math-host" />
      {!ready && (
        <div className="sk-quiz-math sk-quiz-loading">
          {t("Loading the math field…")}
        </div>
      )}
      {!disabled && (
        <div className="sk-quiz-keys" role="group" aria-label={t("Math keys")}>
          {KEYS.map((key) => (
            <button
              key={key.name}
              type="button"
              className="sk-quiz-key"
              title={keyName(key.name)}
              aria-label={keyName(key.name)}
              disabled={!ready}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                field.current?.insert(key.insert, {
                  focus: true,
                  selectionMode: "placeholder",
                });
                if (field.current) change.current(field.current.value);
              }}
            >
              <Tex latex={key.show} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
