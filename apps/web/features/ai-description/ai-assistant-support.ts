import { ApiError } from "@/shared/api/client";
import {
  type DescriptionLanguage,
  type DescriptionTone,
  type GenerateDescriptionPayload,
} from "./ai-description.api";
import { type LongTermListingPayload } from "../long-term/long-term.api";

/** Browser speech APIs, option lists and request/error helpers for the AI description assistant. */

export type RecognitionAlternative = { transcript: string };
export type RecognitionResult = {
  isFinal: boolean;
  length: number;
  [index: number]: RecognitionAlternative;
};
export type RecognitionEvent = {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
};
export type RecognitionErrorEvent = { error: string };
export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
export type RecognitionConstructor = new () => Recognition;

export function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

export type VoiceLanguage = "en-US" | "bn-BD";
export const voiceLanguages: Array<{ value: VoiceLanguage; label: string }> = [
  { value: "en-US", label: "English (US)" },
  { value: "bn-BD", label: "বাংলা (BD)" },
];
export const tones: Array<{ value: DescriptionTone; label: string }> = [
  { value: "professional", label: "Professional" },
  { value: "family", label: "Family-Friendly" },
  { value: "student", label: "Student / Bachelor" },
];
export const outputLanguages: Array<{ value: DescriptionLanguage; label: string }> = [
  { value: "en", label: "English" },
  { value: "bn", label: "বাংলা" },
];

export const recognitionErrors: Record<string, string> = {
  "not-allowed":
    "Microphone access was blocked. Allow the microphone for this site in your browser settings and try again.",
  "service-not-allowed":
    "Speech recognition is not allowed in this browser. Type your highlights instead.",
  "no-speech": "No speech was detected. Click Speak and try again.",
  "audio-capture": "No microphone was found. Check that one is connected.",
  network: "Speech recognition needs an internet connection. Check your connection and try again.",
  "language-not-supported":
    "This browser cannot recognise the selected language. Try the other language or type instead.",
};

/** Number fields in the form are strings; blank or non-numeric values are left out of the request. */
export function optionalNumber(value: string | number | null) {
  if (value === null || value === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function toRequest(
  form: LongTermListingPayload,
  extras: { tone: DescriptionTone; outputLanguage: DescriptionLanguage; highlights: string },
): GenerateDescriptionPayload {
  const text = (value: string) => value.trim() || undefined;
  return {
    title: text(form.title),
    propertyType: form.propertyType || undefined,
    city: text(form.city),
    area: text(form.area),
    streetAddress: text(form.address),
    monthlyRent: optionalNumber(form.price),
    // 0 bedrooms/bathrooms is the form's untouched default, so it is not sent as a fact.
    bedrooms: form.bedrooms > 0 ? form.bedrooms : undefined,
    bathrooms: form.bathrooms > 0 ? form.bathrooms : undefined,
    floorAreaSqFt: optionalNumber(form.floorAreaSqft),
    floorNumber: optionalNumber(form.floorNumber),
    minimumLeaseMonths: optionalNumber(form.minimumLeaseMonths),
    securityDeposit: optionalNumber(form.securityDeposit),
    furnished: form.furnished,
    availableFrom: form.availableFrom || undefined,
    tone: extras.tone,
    outputLanguage: extras.outputLanguage,
    highlights: text(extras.highlights),
  };
}

export function describeError(error: unknown) {
  if (error instanceof ApiError && error.code === "AI_SERVICE_NOT_CONFIGURED")
    return "AI generation is unavailable: GEMINI_API_KEY is not configured on the API server (set it in apps/api/.env and restart the API).";
  if (error instanceof ApiError && error.details.length)
    return `${error.message} ${error.details.map((item) => item.message).join(" ")}`;
  return error instanceof Error
    ? error.message
    : "The description could not be generated. Please try again.";
}
export type SpeechSupport = { recognition: boolean; synthesis: boolean };
let cachedSupport: SpeechSupport | null = null;
export const subscribeNever = () => () => {};
export const serverSupport = (): SpeechSupport | null => null;
/** Browser capabilities never change during a session, so one cached snapshot keeps useSyncExternalStore stable. */
export function browserSupport(): SpeechSupport {
  cachedSupport ??= {
    recognition: recognitionConstructor() !== null,
    synthesis: "speechSynthesis" in window,
  };
  return cachedSupport;
}
