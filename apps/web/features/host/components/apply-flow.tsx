"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/client";
import { formatDate } from "../../../shared/i18n";
import { useT } from "../../../shared/i18n/provider";
import {
  HOSTING_TYPES,
  hostApi,
  type HostApplication,
  type HostApplicationInput,
  type HostingType,
} from "../api";
import { CUSTOMER_HOME, HOST_HOME, storeMode } from "../../../shared/mode";
import { useAppUser } from "../../../shared/shell/use-app-user";
import { ErrorState, Skeleton } from "../../../shared/ui/states";
import "./apply.css";

const BIO_MAX = 600;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

type Screen = { kind: "loading" } | { kind: "error" } | { kind: "ready"; data: HostApplication };

/** The whole `/host/apply` experience: form, success message, pending status and rejection with Re-apply (spec 11 §11). */
export function ApplyFlow() {
  const { t, lang } = useT();
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { refresh } = useAppUser();
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [reapplying, setReapplying] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const load = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) throw new Error("no token");
      setScreen({ kind: "ready", data: await hostApi.application(token) });
    } catch {
      setScreen({ kind: "error" });
    }
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace("/sign-in?redirect_url=/host/apply");
      return;
    }
    // Starting a fetch from an effect is the intended pattern; state is set from its callbacks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [isLoaded, isSignedIn, router, load]);

  const status = screen.kind === "ready" ? screen.data.status : null;
  useEffect(() => {
    if (status === "VERIFIED") {
      storeMode("host");
      refresh();
      router.replace(HOST_HOME);
    }
  }, [status, router, refresh]);

  if (screen.kind === "loading" || status === "VERIFIED")
    return (
      <main className="apply-page" aria-busy="true">
        <Skeleton height={40} width={320} />
        <Skeleton height={240} />
      </main>
    );
  if (screen.kind === "error")
    return (
      <main className="apply-page">
        <ErrorState
          onRetry={() => {
            setScreen({ kind: "loading" });
            void load();
          }}
        />
      </main>
    );

  const { data } = screen;

  if (justSubmitted) {
    return (
      <main className="apply-page">
        <div className="apply-card success" role="status" aria-live="polite">
          <h1>{t("apply.submitted")}</h1>
          {t("apply.submitted.sub") && <p className="muted">{t("apply.submitted.sub")}</p>}
          <Link className="button" href={CUSTOMER_HOME}>
            {t("apply.backToDashboard")}
          </Link>
        </div>
      </main>
    );
  }

  if (data.status === "PENDING" || (data.status === "REJECTED" && !reapplying)) {
    const rejected = data.status === "REJECTED";
    return (
      <main className="apply-page">
        <div className="apply-card" aria-live="polite">
          <h1>{rejected ? t("apply.rejected") : t("apply.pending")}</h1>
          {data.submittedAt && (
            <p className="muted">
              {t("apply.submittedOn", { date: formatDate(lang, data.submittedAt) })}
            </p>
          )}
          {rejected && data.notes && (
            <blockquote className="apply-note">
              <strong>{t("apply.reason")}</strong>
              <p>{data.notes}</p>
            </blockquote>
          )}
          {!rejected && <p>{t("apply.pendingBody")}</p>}
          <Summary data={data} />
          <div className="apply-actions">
            {rejected && (
              <button type="button" className="button" onClick={() => setReapplying(true)}>
                {t("apply.reapply")}
              </button>
            )}
            <Link className="button secondary" href={CUSTOMER_HOME}>
              {t("apply.backToDashboard")}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="apply-page">
      <header>
        <h1>{t("apply.title")}</h1>
        <p className="apply-intro">{t("apply.intro")}</p>
      </header>
      <ApplyForm
        initial={data}
        onSubmitted={(next) => {
          setScreen({ kind: "ready", data: next });
          setJustSubmitted(true);
          refresh();
        }}
        onConflict={() => {
          setReapplying(false);
          void load();
          refresh();
        }}
      />
    </main>
  );
}

function Summary({ data }: { data: HostApplication }) {
  const { t } = useT();
  const application = data.application;
  if (!application) return null;
  return (
    <section className="apply-summary" aria-label={t("apply.summary")}>
      <h2>{t("apply.summary")}</h2>
      <dl>
        <dt>{t("apply.field.types")}</dt>
        <dd>{application.hostingTypes.map((type) => t(`apply.type.${type}`)).join(", ")}</dd>
        <dt>
          {t("apply.field.city")} / {t("apply.field.area")}
        </dt>
        <dd>{[application.area, application.city].filter(Boolean).join(", ")}</dd>
        <dt>{t("apply.field.bio")}</dt>
        <dd>{application.bio}</dd>
      </dl>
    </section>
  );
}

function ApplyForm({
  initial,
  onSubmitted,
  onConflict,
}: {
  initial: HostApplication;
  onSubmitted: (data: HostApplication) => void;
  onConflict: () => void;
}) {
  const { t } = useT();
  const { getToken } = useAuth();
  const previous = initial.application;
  const [types, setTypes] = useState<HostingType[]>(previous?.hostingTypes ?? []);
  const [bio, setBio] = useState(previous?.bio ?? "");
  const [city, setCity] = useState(previous?.city ?? "");
  const [area, setArea] = useState(previous?.area ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [documentKey, setDocumentKey] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);

  const toggleType = (type: HostingType) =>
    setTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setFieldErrors((current) => ({ ...current, documentKey: "" }));
    if (!FILE_TYPES.includes(file.type) || file.size > MAX_FILE_BYTES) {
      setFieldErrors((current) => ({ ...current, documentKey: t("apply.upload.hint") }));
      return;
    }
    setFileName(file.name);
    setDocumentKey(null);
    setProgress(0);
    try {
      const token = await getToken();
      if (!token) throw new Error("expired");
      setDocumentKey(await hostApi.uploadDocument(token, file, setProgress));
    } catch (caught) {
      setFileName("");
      setError(caught instanceof Error ? caught.message : t("apply.error.generic"));
    } finally {
      setProgress(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setFieldErrors({});
    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("expired");
      const input: HostApplicationInput = {
        hostingTypes: types,
        bio,
        city,
        area,
        phone,
        ...(documentKey ? { documentKey } : {}),
      };
      onSubmitted(await hostApi.submit(token, input));
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        onConflict();
        return;
      }
      if (caught instanceof ApiError) {
        setError(caught.message);
        setFieldErrors(
          Object.fromEntries(caught.details.map((item) => [item.field, item.message])),
        );
      } else setError(t("apply.error.generic"));
    } finally {
      setSubmitting(false);
    }
  }

  const uploading = progress !== null;
  return (
    <form className="apply-form" onSubmit={submit} noValidate>
      {error && (
        <p className="apply-error" role="alert">
          {error}
        </p>
      )}

      <fieldset>
        <legend>{t("apply.field.types")}</legend>
        <div className="apply-chips">
          {HOSTING_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={types.includes(type)}
              onClick={() => toggleType(type)}
            >
              {t(`apply.type.${type}`)}
            </button>
          ))}
        </div>
        {fieldErrors.hostingTypes && (
          <span className="field-error">{fieldErrors.hostingTypes}</span>
        )}
      </fieldset>

      <label>
        {t("apply.field.bio")}
        <textarea
          value={bio}
          maxLength={BIO_MAX}
          rows={5}
          onChange={(event) => setBio(event.target.value)}
        />
        <span className="apply-count">{t("apply.bio.count", { count: bio.length })}</span>
        {fieldErrors.bio && <span className="field-error">{fieldErrors.bio}</span>}
      </label>

      <div className="apply-row">
        <label>
          {t("apply.field.city")}
          <input
            value={city}
            maxLength={100}
            onChange={(event) => setCity(event.target.value)}
            autoComplete="address-level2"
          />
          {fieldErrors.city && <span className="field-error">{fieldErrors.city}</span>}
        </label>
        <label>
          {t("apply.field.area")}
          <input value={area} maxLength={100} onChange={(event) => setArea(event.target.value)} />
          {fieldErrors.area && <span className="field-error">{fieldErrors.area}</span>}
        </label>
      </div>

      <label>
        {t("apply.field.phone")}
        <input
          type="tel"
          inputMode="tel"
          value={phone}
          placeholder="01XXXXXXXXX"
          onChange={(event) => setPhone(event.target.value)}
          autoComplete="tel"
        />
        {fieldErrors.phone && <span className="field-error">{fieldErrors.phone}</span>}
      </label>

      <div className="apply-upload">
        <span className="apply-label">{t("apply.field.document")}</span>
        <input
          ref={fileInput}
          type="file"
          accept={FILE_TYPES.join(",")}
          className="sr-only"
          id="apply-file"
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
        <label className="button secondary" htmlFor="apply-file">
          {documentKey || fileName ? t("apply.upload.replace") : t("apply.upload.choose")}
        </label>
        <span className="muted" role="status">
          {uploading
            ? t("apply.upload.uploading", { percent: progress ?? 0 })
            : documentKey
              ? `${t("apply.upload.done")}: ${fileName}`
              : previous?.hasDocument
                ? t("apply.upload.existing")
                : t("apply.upload.hint")}
        </span>
        <span className="muted">{t("apply.docPrivacy")}</span>
        {fieldErrors.documentKey && <span className="field-error">{fieldErrors.documentKey}</span>}
      </div>

      <button className="button" type="submit" disabled={uploading || submitting}>
        {submitting ? t("apply.submitting") : t("apply.submit")}
      </button>
    </form>
  );
}
