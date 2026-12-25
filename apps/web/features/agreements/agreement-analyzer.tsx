"use client";

import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../../shared/api/client";
import { formatNumber } from "../../shared/i18n";
import { useT } from "../../shared/i18n/provider";
import { Icon } from "../../shared/ui/icons/icon";
import { analyzeAgreement, type AnalysisResult, type Perspective } from "./api";
import {
  ACCEPT_ATTRIBUTE,
  MAX_FILES,
  MAX_TEXT_CHARS,
  MAX_TOTAL_BYTES,
  MIN_TEXT_CHARS,
  fileToBase64,
  formatBytes,
  screenFiles,
  textLengthState,
} from "./file-rules";
import { ResultView } from "./result-view";

type Phase = "idle" | "running" | "done";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function AgreementAnalyzer() {
  const { t, lang } = useT();
  const { isLoaded, isSignedIn, getToken } = useAuth();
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
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(1);
  const [slow, setSlow] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (phase !== "running") return;
    const timers = [
      setTimeout(() => setStage(2), 5000),
      setTimeout(() => setStage(3), 14000),
      setTimeout(() => setSlow(true), 10000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  const textState = textLengthState(text);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const hasInput = tab === "paste" ? textState === "ok" : files.length > 0;
  const canSubmit = hasInput && consent && phase === "idle" && isSignedIn === true;

  function addFiles(list: FileList | File[]) {
    const { accepted, problem } = screenFiles(files, Array.from(list));
    const accepts = new Set(accepted);
    setFiles((previous) => [...previous, ...Array.from(list).filter((file) => accepts.has(file))]);
    setError(
      problem === "type"
        ? t("agr.err.type")
        : problem === "size"
          ? t("agr.err.size")
          : problem === "count"
            ? t("agr.err.count")
            : "",
    );
    setNotice("");
  }

  async function submit() {
    if (!canSubmit) return;
    setError("");
    setNotice("");
    setStage(1);
    setSlow(false);
    setPhase("running");
    const abort = new AbortController();
    controller.current = abort;
    try {
      const token = await getToken();
      if (!token) throw new ApiError(401, "UNAUTHENTICATED", t("agr.err.signin"));
      const source =
        tab === "paste"
          ? { kind: "text" as const, text }
          : {
              kind: "files" as const,
              files: await Promise.all(
                files.map(async (file) => ({
                  mimeType: file.type,
                  fileName: file.name,
                  dataBase64: await fileToBase64(file).catch(() => {
                    throw new ApiError(0, "READ", t("agr.err.read"));
                  }),
                })),
              ),
            };
      const data = await analyzeAgreement(
        token,
        { source, perspective, outputLanguage, ...(listingId ? { listingId } : {}) },
        abort.signal,
      );
      setResult(data);
      setPhase("done");
    } catch (cause) {
      setPhase("idle");
      if (abort.signal.aborted || (cause instanceof DOMException && cause.name === "AbortError")) {
        setNotice(t("agr.cancelled"));
        return;
      }
      setError(cause instanceof ApiError ? cause.message : t("agr.err.generic"));
    } finally {
      controller.current = null;
    }
  }

  function reset() {
    setResult(null);
    setPhase("idle");
    setText("");
    setFiles([]);
    setConsent(false);
    setError("");
    setNotice("");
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
          <div role="tabpanel" id={`${uid}-p-paste`} aria-labelledby={`${uid}-t-paste`}>
            <label htmlFor={`${uid}-text`} className="agr-label">
              {t("agr.paste.label")}
            </label>
            <textarea
              id={`${uid}-text`}
              className="agr-textarea"
              rows={10}
              value={text}
              disabled={running}
              placeholder={t("agr.paste.placeholder")}
              onChange={(event) => setText(event.target.value)}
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
        ) : (
          <div role="tabpanel" id={`${uid}-p-upload`} aria-labelledby={`${uid}-t-upload`}>
            <div
              className={`agr-drop${dragging ? " is-drag" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (!running) addFiles(event.dataTransfer.files);
              }}
            >
              <Icon name="plus" size={28} />
              <p>{t("agr.upload.drop")}</p>
              <button
                type="button"
                className="button secondary"
                disabled={running}
                onClick={() => fileInput.current?.click()}
              >
                {t("agr.upload.choose")}
              </button>
              <input
                ref={fileInput}
                type="file"
                hidden
                multiple
                accept={ACCEPT_ATTRIBUTE}
                onChange={(event) => {
                  if (event.target.files) addFiles(event.target.files);
                  event.target.value = "";
                }}
              />
              <p className="agr-muted">
                {t("agr.upload.hint", {
                  count: formatNumber(lang, MAX_FILES),
                  size: formatNumber(lang, MAX_TOTAL_BYTES / 1024 / 1024),
                })}
              </p>
            </div>
            {files.length > 0 && (
              <ul className="agr-files" aria-label={t("agr.tab.upload")}>
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <span className="agr-file-name">{file.name}</span>
                    <span className="agr-muted">{formatBytes(file.size)}</span>
                    <button
                      type="button"
                      aria-label={t("agr.upload.remove", { name: file.name })}
                      disabled={running}
                      onClick={() =>
                        setFiles((previous) => previous.filter((_, position) => position !== index))
                      }
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {files.length > 0 && (
              <p className="agr-muted">
                {formatBytes(totalBytes)} / {formatBytes(MAX_TOTAL_BYTES)}
              </p>
            )}
          </div>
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
            <button
              type="button"
              className="button secondary"
              onClick={() => controller.current?.abort()}
            >
              {t("agr.cancel")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
