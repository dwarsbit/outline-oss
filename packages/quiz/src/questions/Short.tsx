import { t } from "@scholarkit/i18n";

/** Short answer: a sentence or three in the student's own words. */
export function Short({
  text,
  onChange,
  disabled,
}: {
  text: string;
  onChange: (text: string) => void;
  disabled?: boolean;
}) {
  return (
    <textarea
      className="sk-quiz-textarea"
      rows={3}
      maxLength={2000}
      aria-label={t("Your answer")}
      placeholder={t("In your own words, in one to three sentences")}
      value={text}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
