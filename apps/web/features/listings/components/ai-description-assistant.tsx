"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError } from "../../../shared/api/client";
import { generateListingDescription, type DescriptionLanguage, type DescriptionTone, type GenerateDescriptionPayload, type LongTermListingPayload } from "../api";
import "./ai-assistant.css";

// Minimal Web Speech API types: TypeScript's DOM library does not ship SpeechRecognition.
type RecognitionAlternative = { transcript: string };
type RecognitionResult = { isFinal: boolean; length: number; [index: number]: RecognitionAlternative };
type RecognitionEvent = { resultIndex: number; results: { length: number; [index: number]: RecognitionResult } };
type RecognitionErrorEvent = { error: string };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

type VoiceLanguage = "en-US" | "bn-BD";
const voiceLanguages: Array<{ value: VoiceLanguage; label: string }> = [{ value: "en-US", label: "English (US)" }, { value: "bn-BD", label: "বাংলা (BD)" }];
const tones: Array<{ value: DescriptionTone; label: string }> = [{ value: "professional", label: "Professional" }, { value: "family", label: "Family-Friendly" }, { value: "student", label: "Student / Bachelor" }];
const outputLanguages: Array<{ value: DescriptionLanguage; label: string }> = [{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }];

const recognitionErrors: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow the microphone for this site in your browser settings and try again.",
  "service-not-allowed": "Speech recognition is not allowed in this browser. Type your highlights instead.",
  "no-speech": "No speech was detected. Click Speak and try again.",
  "audio-capture": "No microphone was found. Check that one is connected.",
  network: "Speech recognition needs an internet connection. Check your connection and try again.",
  "language-not-supported": "This browser cannot recognise the selected language. Try the other language or type instead.",
};

/** Number fields in the form are strings; blank or non-numeric values are left out of the request. */
function optionalNumber(value: string | number | null) {
  if (value === null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toRequest(form: LongTermListingPayload, extras: { tone: DescriptionTone; outputLanguage: DescriptionLanguage; highlights: string }): GenerateDescriptionPayload {
  const text = (value: string) => value.trim() || undefined;
  return {
    title: text(form.title), propertyType: form.propertyType || undefined, city: text(form.city), area: text(form.area), streetAddress: text(form.address),
    monthlyRent: optionalNumber(form.price),
    // 0 bedrooms/bathrooms is the form's untouched default, so it is not sent as a fact.
    bedrooms: form.bedrooms > 0 ? form.bedrooms : undefined, bathrooms: form.bathrooms > 0 ? form.bathrooms : undefined,
    floorAreaSqFt: optionalNumber(form.floorAreaSqft), floorNumber: optionalNumber(form.floorNumber), minimumLeaseMonths: optionalNumber(form.minimumLeaseMonths),
    securityDeposit: optionalNumber(form.securityDeposit), furnished: form.furnished, availableFrom: form.availableFrom || undefined,
    tone: extras.tone, outputLanguage: extras.outputLanguage, highlights: text(extras.highlights),
  };
}

function describeError(error: unknown) {
  if (error instanceof ApiError && error.code === "AI_SERVICE_NOT_CONFIGURED") return "AI generation is unavailable: GEMINI_API_KEY is not configured on the API server (set it in apps/api/.env and restart the API).";
  if (error instanceof ApiError && error.details.length) return `${error.message} ${error.details.map((item) => item.message).join(" ")}`;
  return error instanceof Error ? error.message : "The description could not be generated. Please try again.";
}

type Props = {
  form: LongTermListingPayload;
  /** Receives the generated text; the parent puts it into the Description field for the provider to edit. */
  onGenerated: (description: string) => void;
};

type SpeechSupport = { recognition: boolean; synthesis: boolean };
let cachedSupport: SpeechSupport | null = null;
const subscribeNever = () => () => {};
const serverSupport = (): SpeechSupport | null => null;
/** Browser capabilities never change during a session, so one cached snapshot keeps useSyncExternalStore stable. */
function browserSupport(): SpeechSupport {
  cachedSupport ??= { recognition: recognitionConstructor() !== null, synthesis: "speechSynthesis" in window };
  return cachedSupport;
}

export function AiDescriptionAssistant({ form, onGenerated }: Props) {
  const { getToken } = useAuth();
  const [highlights, setHighlights] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>("en-US");
  const [tone, setTone] = useState<DescriptionTone>("professional");
  const [outputLanguage, setOutputLanguage] = useState<DescriptionLanguage>("en");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  // Server snapshot is null so the server render and hydration match; the client snapshot then reports real support.
  const support = useSyncExternalStore(subscribeNever, browserSupport, serverSupport);
  const recognitionRef = useRef<Recognition | null>(null);
  const lastGeneratedRef = useRef("");

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const hasContext = Boolean(form.title.trim() || form.city.trim() || form.area.trim());
  const description = form.description.trim();

  function startListening() {
    const Constructor = recognitionConstructor();
    if (!Constructor) return;
    setVoiceError("");
    const recognition = new Constructor();
    recognition.lang = voiceLanguage;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let pending = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result?.[0]?.transcript.trim() ?? "";
        if (!transcript) continue;
        if (result?.isFinal) setHighlights((current) => (current.trim() ? `${current.trimEnd()} ${transcript}` : transcript));
        else pending += `${transcript} `;
      }
      setInterim(pending.trim());
    };
    recognition.onerror = (event) => { if (event.error !== "aborted") setVoiceError(recognitionErrors[event.error] ?? `Speech recognition stopped (${event.error}).`); };
    recognition.onend = () => { setListening(false); setInterim(""); recognitionRef.current = null; };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setVoiceError("Speech recognition could not start. Try again.");
      recognitionRef.current = null;
    }
  }

  function stopListening() {
    recognitionRef.current?.stop();
  }

  function changeVoiceLanguage(value: VoiceLanguage) {
    // Recognition keeps the language it started with, so stop before switching.
    recognitionRef.current?.stop();
    setVoiceLanguage(value);
  }

  async function generate() {
    setError(""); setNotice("");
    if (!hasContext) { setError("Add at least a title, city or area before generating a description."); return; }
    if (description && form.description !== lastGeneratedRef.current && !window.confirm("Replace the current description with an AI-generated one?")) return;
    setGenerating(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const result = await generateListingDescription(token, toRequest(form, { tone, outputLanguage, highlights }));
      lastGeneratedRef.current = result.description;
      onGenerated(result.description);
      setNotice("AI draft added to the Description field. Review it and correct anything inaccurate before saving.");
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setGenerating(false);
    }
  }

  function toggleListen() {
    const synthesis = window.speechSynthesis;
    if (speaking) { synthesis.cancel(); setSpeaking(false); return; }
    if (!description) return;
    const lang = /[ঀ-৿]/.test(description) ? "bn-BD" : "en-US";
    const utterance = new SpeechSynthesisUtterance(description);
    utterance.lang = lang;
    const voice = synthesis.getVoices().find((item) => item.lang.replace("_", "-").toLowerCase().startsWith(lang.slice(0, 2)));
    if (voice) utterance.voice = voice;
    setSpeechNotice(!voice && lang === "bn-BD" ? "No Bangla voice is installed on this device, so playback may be silent or use a different voice." : "");
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synthesis.cancel();
    synthesis.speak(utterance);
    setSpeaking(true);
  }

  return (
    <section className="ai-assistant" aria-labelledby="ai-assistant-heading">
      <div className="ai-assistant-head">
        <h3 id="ai-assistant-heading">AI Description Assistant</h3>
        <p className="muted">Speak or type the highlights, then let AI draft the description from these details. It only uses what you provide.</p>
      </div>

      <div className="ai-voice-bar">
        <label className="ai-inline-field">
          <span>Voice language</span>
          <select value={voiceLanguage} onChange={(event) => changeVoiceLanguage(event.target.value as VoiceLanguage)} disabled={support?.recognition === false}>
            {voiceLanguages.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button type="button" className={`ai-button${listening ? " is-recording" : ""}`} onClick={listening ? stopListening : startListening} disabled={!support?.recognition} aria-pressed={listening}>
          {listening ? <><span className="ai-rec-dot" aria-hidden="true" /> Stop</> : "🎙️ Speak"}
        </button>
        {support && !support.recognition && <p className="ai-hint">Voice input isn’t supported in this browser (try Chrome or Edge). You can type the highlights instead.</p>}
      </div>

      <label className="ai-field">
        <span>Highlights / Notes</span>
        <textarea value={highlights} onChange={(event) => setHighlights(event.target.value)} maxLength={2000} placeholder="e.g. South-facing, 24/7 generator and lift, near Dhanmondi Lake — or ধানমন্ডিতে ৩ বেডরুমের ফ্ল্যাট, লিফট আছে" />
      </label>
      {listening && <p className="ai-live" aria-live="polite">{interim ? `Hearing: ${interim}` : "Listening… speak now."}</p>}
      {voiceError && <p className="field-error" role="alert">{voiceError}</p>}

      <div className="ai-options">
        <label className="ai-inline-field">
          <span>Tone</span>
          <select value={tone} onChange={(event) => setTone(event.target.value as DescriptionTone)}>
            {tones.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="ai-inline-field">
          <span>Output language</span>
          <select value={outputLanguage} onChange={(event) => setOutputLanguage(event.target.value as DescriptionLanguage)}>
            {outputLanguages.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>

      <div className="ai-actions">
        <button type="button" className="button" onClick={() => void generate()} disabled={generating} aria-busy={generating}>
          {generating ? <><span className="ai-spinner" aria-hidden="true" /> Generating…</> : "✨ Generate with AI"}
        </button>
        <button type="button" className="button secondary" onClick={toggleListen} disabled={!support?.synthesis || (!description && !speaking)} aria-pressed={speaking}>
          {speaking ? "⏹️ Stop" : "🔊 Listen"}
        </button>
      </div>
      {!hasContext && <p className="ai-hint">Fill in the title, city or area first so the AI has something to describe.</p>}
      {support && !support.synthesis && <p className="ai-hint">Read-aloud isn’t supported in this browser.</p>}
      {speechNotice && <p className="ai-hint">{speechNotice}</p>}
      {error && <p className="ai-error" role="alert">{error}</p>}
      {notice && <p className="ai-notice" role="status">{notice}</p>}
    </section>
  );
}
