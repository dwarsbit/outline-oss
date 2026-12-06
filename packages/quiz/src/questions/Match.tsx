import type { QuizMasterKey } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { TextWithMath } from "../Tex";
import { Place, Placer, Tray, type Placed } from "./Placer";

/** Match: each term on the left gets one card from the right. */
export function Match({
  left,
  right,
  matched,
  onChange,
  disabled,
  answer,
}: {
  left: string[];
  right: string[];
  matched: Placed;
  onChange: (matched: Placed) => void;
  disabled?: boolean;
  /** After marking: the right pairs. */
  answer?: Extract<QuizMasterKey, { kind: "match" }>;
}) {
  return (
    <Placer cards={right} placed={matched} onChange={onChange} disabled={disabled}>
      <div className="sk-quiz-pairs">
        {left.map((term, n) => (
          <div key={n} className="sk-quiz-pair">
            <span className="sk-quiz-pair-term">
              <TextWithMath text={term} />
            </span>
            <Place
              at={n}
              name={term}
              right={answer ? matched[n] === answer.matched[n] : undefined}
            />
          </div>
        ))}
      </div>
      {!disabled && <Tray label={t("Pairs")} />}
    </Placer>
  );
}
