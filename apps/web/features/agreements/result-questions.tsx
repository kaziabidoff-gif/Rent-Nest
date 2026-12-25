import { useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { CopyButton } from "./result-parts";

/** Questions to put to the other side, each of which can be ticked off. */
export function QuestionList({ questions }: { questions: string[] }) {
  const { t } = useT();
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  if (questions.length === 0) return null;

  function toggle(index: number) {
    setTicked((previous) => {
      const next = new Set(previous);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  return (
    <div className="agr-card">
      <div className="agr-row">
        <h3>{t("agr.questions.title")}</h3>
        <CopyButton
          label={t("agr.copyAll")}
          text={questions.map((question, index) => `${index + 1}. ${question}`).join("\n")}
        />
      </div>
      <ul className="agr-check-list">
        {questions.map((question, index) => (
          <li key={index}>
            <label>
              <input type="checkbox" checked={ticked.has(index)} onChange={() => toggle(index)} />
              <span>{question}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
