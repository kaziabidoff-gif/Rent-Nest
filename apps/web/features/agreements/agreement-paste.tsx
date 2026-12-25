import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { MAX_TEXT_CHARS, MIN_TEXT_CHARS, textLengthState } from "./file-rules";

export function AgreementPaste({
  uid,
  text,
  disabled,
  onChange,
}: {
  uid: string;
  text: string;
  disabled: boolean;
  onChange: (text: string) => void;
}) {
  const { t, lang } = useT();
  const textState = textLengthState(text);

  return (
    <div role="tabpanel" id={`${uid}-p-paste`} aria-labelledby={`${uid}-t-paste`}>
      <label htmlFor={`${uid}-text`} className="agr-label">
        {t("agr.paste.label")}
      </label>
      <textarea
        id={`${uid}-text`}
        className="agr-textarea"
        rows={10}
        value={text}
        disabled={disabled}
        placeholder={t("agr.paste.placeholder")}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${uid}-count`}
      />
      <p
        id={`${uid}-count`}
        className={`agr-count${textState === "long" || textState === "short" ? " is-bad" : ""}`}
      >
        {t("agr.paste.count", {
          n: formatNumber(lang, text.trim().length),
          min: formatNumber(lang, MIN_TEXT_CHARS),
          max: formatNumber(lang, MAX_TEXT_CHARS),
        })}
      </p>
    </div>
  );
}
