import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { useT } from "@/shared/i18n/provider";
import {
  analyzeAgreement,
  type AnalysisResult,
  type AnalyzeInput,
  type Perspective,
} from "./agreements.api";
import { fileToBase64 } from "./file-rules";

type Phase = "idle" | "running" | "done";
type Request = {
  tab: "paste" | "upload";
  text: string;
  files: File[];
  perspective: Perspective;
  outputLanguage: "en" | "bn";
  listingId: string | null;
};

/** Runs one analysis: what is happening, what came back, and cancelling it. */
export function useAgreementAnalysis() {
  const { t } = useT();
  const { getToken } = useAuth();
  const [phase, setPhase] = useState<Phase>("idle");
  const [stage, setStage] = useState(1);
  const [slow, setSlow] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const controller = useRef<AbortController | null>(null);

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

  /** The chosen input in the shape the API takes; files are read into base64 here. */
  async function sourceOf({ tab, text, files }: Request): Promise<AnalyzeInput["source"]> {
    if (tab === "paste") return { kind: "text", text };
    const encoded = files.map(async (file) => ({
      mimeType: file.type,
      fileName: file.name,
      dataBase64: await fileToBase64(file).catch(() => {
        throw new ApiError(0, "READ", t("agr.err.read"));
      }),
    }));
    return { kind: "files", files: await Promise.all(encoded) };
  }

  async function run(request: Request) {
    const { perspective, outputLanguage, listingId } = request;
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
      const source = await sourceOf(request);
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
    setError("");
    setNotice("");
  }

  return {
    phase,
    stage,
    slow,
    notice,
    error,
    result,
    setError,
    setNotice,
    run,
    reset,
    cancel: () => controller.current?.abort(),
  };
}
