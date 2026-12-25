import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/shared/api/client";
import { type Commute } from "../search/listing-search";

type Match = { id: string; commuteSeconds: number };
type Answer = { key: string; minutesById?: Map<string, number>; error?: string };

export type TravelTimes = {
  minutesById: Map<string, number> | null;
  loading: boolean;
  error: string | null;
};

const UNAVAILABLE = "Commute matches are temporarily unavailable.";

/** Journey minutes from each home for rent to the place named. The API compares up to 20 homes. */
export function useTravelTimes(
  commute: Commute | null,
  filters: { city?: string; maxPrice?: string; bedrooms?: string },
): TravelTimes {
  const body = commute
    ? JSON.stringify({ destination: commute.to, travelMode: commute.by, filters })
    : null;
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!body) return;
    const controller = new AbortController();
    void fetch(`${API_BASE_URL}/api/v1/matching`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: controller.signal,
    })
      .then(async (response) => {
        const reply = await response.json().catch(() => null);
        if (!response.ok) throw new Error(reply?.error?.message ?? UNAVAILABLE);
        const minutes = (reply.data as Match[]).map(
          (match) => [match.id, Math.max(1, Math.round(match.commuteSeconds / 60))] as const,
        );
        setAnswer({ key: body, minutesById: new Map(minutes) });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setAnswer({ key: body, error: cause instanceof Error ? cause.message : UNAVAILABLE });
      });
    return () => controller.abort();
  }, [body]);

  // An answer only counts for the question that is still being asked.
  const current = answer && answer.key === body ? answer : null;
  return {
    minutesById: current?.minutesById ?? null,
    loading: Boolean(body) && !current,
    error: current?.error ?? null,
  };
}
