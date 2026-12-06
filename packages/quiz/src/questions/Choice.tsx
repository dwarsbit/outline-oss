import type { QuizMasterKey } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { Check, X } from "lucide-react";
import { TextWithMath } from "../Tex";

/** Multiple choice: one pick, or several when more than one choice is right. */
export function Choice({
  choices,
  multiple,
  picked,
  onChange,
  disabled,
  answer,
}: {
  choices: string[];
  multiple: boolean;
  picked: number[];
  onChange: (picked: number[]) => void;
  disabled?: boolean;
  /** After marking: the right choices. */
  answer?: Extract<QuizMasterKey, { kind: "choice" }>;
}) {
  const toggle = (n: number) =>
    onChange(
      multiple
        ? picked.includes(n)
          ? picked.filter((one) => one !== n)
          : [...picked, n].sort((a, b) => a - b)
        : [n],
    );
  return (
    <div
      className="sk-quiz-choices"
      role={multiple ? "group" : "radiogroup"}
      aria-label={multiple ? t("Pick every right choice") : t("Pick one")}
    >
      {multiple && (
        <p className="sk-quiz-muted sk-quiz-small">{t("More than one is right.")}</p>
      )}
      {choices.map((choice, n) => {
        const right = answer?.picked.includes(n);
        const chosen = picked.includes(n);
        return (
          <button
            key={n}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={chosen}
            className="sk-quiz-choice"
            data-mark={
              answer ? (right ? "right" : chosen ? "wrong" : undefined) : undefined
            }
            disabled={disabled}
            onClick={() => toggle(n)}
          >
            <span
              className="sk-quiz-choice-box"
              data-round={!multiple || undefined}
              aria-hidden
            >
              {chosen && <Check size={12} />}
            </span>
            <span className="sk-quiz-grow">
              <TextWithMath text={choice} />
            </span>
            {answer && right && (
              <Check size={15} className="sk-quiz-right" aria-label={t("Right")} />
            )}
            {answer && chosen && !right && (
              <X size={15} className="sk-quiz-wrong" aria-label={t("Wrong")} />
            )}
          </button>
        );
      })}
    </div>
  );
}
