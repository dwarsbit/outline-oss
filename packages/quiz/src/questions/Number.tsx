import { t } from "@scholarkit/i18n";
import { useId } from "react";
import { parseNumber } from "../answers";

/** Number: typed with a comma or a point, in the unit the question asks for. */
export function NumberAnswer({
  text,
  unit,
  onChange,
  disabled,
}: {
  text: string;
  unit: string;
  onChange: (text: string) => void;
  disabled?: boolean;
}) {
  const hint = useId();
  const unreadable = text.trim() !== "" && parseNumber(text) === null;
  return (
    <div className="sk-quiz-number">
      <div className="sk-quiz-number-row">
        <input
          className="sk-quiz-input"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          aria-label={unit ? t("Your answer, in {unit}", { unit }) : t("Your answer")}
          aria-invalid={unreadable || undefined}
          aria-describedby={hint}
          value={text}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit && <span className="sk-quiz-unit">{unit}</span>}
      </div>
      <p
        id={hint}
        className="sk-quiz-muted sk-quiz-small"
        data-problem={unreadable || undefined}
      >
        {unreadable
          ? t("That isn't a number we can read. Write it like 9.81, 9,81 or 1.5e6.")
          : t("A comma or a point for decimals; 1.5e6 for big numbers.")}
      </p>
    </div>
  );
}
