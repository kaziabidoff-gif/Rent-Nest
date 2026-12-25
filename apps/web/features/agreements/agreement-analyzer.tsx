"use client";

import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import type { Perspective } from "./agreements.api";
import { AgreementPaste } from "./agreement-paste";
import { AgreementUpload } from "./agreement-upload";
import { screenFiles, textLengthState } from "./file-rules";
import { ResultView } from "./result-view";
import { useAgreementAnalysis } from "./use-agreement-analysis";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function AgreementAnalyzer() {
  const { t, lang } = useT();
  const { isLoaded, isSignedIn } = useAuth();
  const params = useSearchParams();
  const uid = useId();
  const listingParam = params.get("listingId");
  const [listingId, setListingId] = useState<string | null>(
    listingParam && uuidPattern.test(listingParam) ? listingParam : null,
  );
  const [tab, setTab] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [perspective, setPerspective] = useState<Perspective>("TENANT");
  const [outputLanguage, setOutputLanguage] = useState<"en" | "bn">(lang);
  const [consent, setConsent] = useState(false);
  const analysis = useAgreementAnalysis();
  const { phase, stage, slow, notice, error, result } = analysis;

  const hasInput = tab === "paste" ? textLengthState(text) === "ok" : files.length > 0;
  const canSubmit = hasInput && consent && phase === "idle" && isSignedIn === true;

  function fileProblem(problem: ReturnType<typeof screenFiles>["problem"]) {
    if (problem === "type") return t("agr.err.type");
    if (problem === "size") return t("agr.err.size");
    if (problem === "count") return t("agr.err.count");
    return "";
  }

  function addFiles(list: FileList) {
    const { accepted, problem } = screenFiles(files, Array.from(list));
    const accepts = new Set(accepted);
    setFiles((previous) => [...previous, ...Array.from(list).filter((file) => accepts.has(file))]);
    analysis.setError(fileProblem(problem));
    analysis.setNotice("");
  }

  function removeFile(index: number) {
    setFiles((previous) => previous.filter((_, position) => position !== index));
  }

  async function submit() {
    if (!canSubmit) return;
    await analysis.run({ tab, text, files, perspective, outputLanguage, listingId });
  }

  function reset() {
    analysis.reset();
    setText("");
    setFiles([]);
    setConsent(false);
  }

  if (isLoaded && !isSignedIn)
    return (
      <div className="agr-card">
        <p>{t("agr.signin")}</p>
      </div>
    );
  if (phase === "done" && result) return <ResultView result={result} onAgain={reset} />;
  const running = phase === "running";

  return (
    <div className="agr">
      <header className="agr-head">
        <h2>{t("agr.title")}</h2>
        <p className="agr-muted">{t("agr.sub")}</p>
      </header>

      <form
        className="agr-card agr-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        aria-busy={running}
      >
        <div role="tablist" className="agr-tabs" aria-label={t("agr.title")}>
          {(["paste", "upload"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`${uid}-t-${name}`}
              aria-selected={tab === name}
              aria-controls={`${uid}-p-${name}`}
              disabled={running}
              className={tab === name ? "is-active" : ""}
              onClick={() => setTab(name)}
            >
              {t(`agr.tab.${name}` as never)}
            </button>
          ))}
        </div>

        {tab === "paste" ? (
          <AgreementPaste uid={uid} text={text} disabled={running} onChange={setText} />
        ) : (
          <AgreementUpload
            uid={uid}
            files={files}
            disabled={running}
            onAdd={addFiles}
            onRemove={removeFile}
          />
        )}

        <div className="agr-options">
          <label className="agr-field">
            <span>{t("agr.perspective")}</span>
            <select
              value={perspective}
              disabled={running}
              onChange={(event) => setPerspective(event.target.value as Perspective)}
            >
              <option value="TENANT">{t("agr.perspective.TENANT")}</option>
              <option value="LANDLORD">{t("agr.perspective.LANDLORD")}</option>
            </select>
          </label>
          <label className="agr-field">
            <span>{t("agr.language")}</span>
            <select
              value={outputLanguage}
              disabled={running}
              onChange={(event) => setOutputLanguage(event.target.value as "en" | "bn")}
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </label>
        </div>
        {listingId && (
          <p className="agr-chip-line">
            <span className="agr-chip">
              <Icon name="home" size={14} />
              {t("agr.comparing")}
            </span>{" "}
            <button type="button" className="link-button" onClick={() => setListingId(null)}>
              {t("agr.comparing.remove")}
            </button>
          </p>
        )}

        <label className="agr-consent">
          <input
            type="checkbox"
            checked={consent}
            disabled={running}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>{t("agr.consent")}</span>
        </label>

        {error && (
          <p className="agr-error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="agr-notice" role="status">
            {notice}
          </p>
        )}
        <div className="agr-status" aria-live="polite">
          {running && (
            <>
              <span className="agr-spinner" aria-hidden="true" />
              <span>{t(`agr.progress.${stage}` as never)}</span>
              {slow && <span className="agr-muted"> {t("agr.progress.slow")}</span>}
            </>
          )}
        </div>

        <div className="agr-actions">
          <button type="submit" className="button" disabled={!canSubmit}>
            {t("agr.analyze")}
          </button>
          {running && (
            <button type="button" className="button secondary" onClick={analysis.cancel}>
              {t("agr.cancel")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
