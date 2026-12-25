import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import { availabilityApi } from "./availability.api";
import { fromDto, hasIssues, sameModel, toDto, type HoursModel } from "./hours-model";

type Loaded = { key: string; model: HoursModel | null; failed: boolean };
type Message = { kind: "ok" | "error"; text: string };

/** Loads one listing's weekly hours, tracks unsaved edits and saves them. */
export function useWeeklyHours(listingId: string, onSaved: () => void) {
  const { t } = useT();
  const { getToken } = useAuth();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [model, setModel] = useState<HoursModel | null>(null);
  const [baseline, setBaseline] = useState<HoursModel | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const key = `${listingId}|${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error();
        const data = await availabilityApi.provider(token, listingId);
        if (cancelled) return;
        const initial = fromDto(data.weekly);
        setModel(initial);
        setBaseline(initial);
        setMessage(null);
        setLoaded({ key, model: initial, failed: false });
      } catch {
        if (!cancelled) setLoaded({ key, model: null, failed: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, listingId, key]);

  const dirty = !!model && !!baseline && !sameModel(model, baseline);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function edit(next: HoursModel) {
    setMessage(null);
    setModel(next);
  }

  const invalid = !!model && hasIssues(model);

  async function save() {
    if (!model || invalid) return;
    setSaving(true);
    setMessage(null);
    try {
      const token = await getToken();
      if (!token) throw new Error();
      const result = await availabilityApi.saveWeekly(token, listingId, toDto(model));
      const saved = fromDto(result.weekly);
      setModel(saved);
      setBaseline(saved);
      const outside = result.warnings?.bookingsOutsideHours ?? 0;
      setMessage({
        kind: "ok",
        text: outside ? `${t("hours.saved")} ${t("hours.warn", { n: outside })}` : t("hours.saved"),
      });
      onSaved();
    } catch (cause) {
      setMessage({
        kind: "error",
        text: cause instanceof Error && cause.message ? cause.message : t("hours.saveError"),
      });
    } finally {
      setSaving(false);
    }
  }

  return {
    current: loaded && loaded.key === key ? loaded : null,
    model,
    dirty,
    invalid,
    saving,
    message,
    edit,
    save,
    reload: () => setReloadKey((value) => value + 1),
  };
}
