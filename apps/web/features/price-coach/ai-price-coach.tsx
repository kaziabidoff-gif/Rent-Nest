"use client";

import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import {
  getPriceCoachAdvice,
  type PriceCoachRequest,
  type PriceCoachResult,
} from "../listings/listings.api";
import "./ai-price-coach.css";

type Props = {
  request: PriceCoachRequest;
  onUsePrice: (price: number) => void;
};

function formatPrice(value: number): string {
  return `৳${value.toLocaleString("en-US")}`;
}

function comparisonKey(request: PriceCoachRequest): string {
  return JSON.stringify(request, (field, value) => (field === "currentPrice" ? undefined : value));
}

export function AiPriceCoach({ request, onUsePrice }: Props) {
  const { getToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState<{ key: string; result: PriceCoachResult } | null>(
    null,
  );
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const key = comparisonKey(request);
  const result = completed?.key === key ? completed.result : null;
  const error = failure?.key === key ? failure.message : "";
  const needsSessionLength =
    request.listingType === "SHORT_TERM" &&
    request.pricingUnit === "SESSION" &&
    (request.sessionDurationMinutes === undefined ||
      request.sessionDurationMinutes < 15 ||
      request.sessionDurationMinutes > 2880);
  const ready = request.city.trim().length >= 2 && !needsSessionLength;

  async function getAdvice() {
    setLoading(true);
    setFailure(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      const advice = await getPriceCoachAdvice(token, request);
      setCompleted({ key, result: advice });
    } catch (caught) {
      setFailure({
        key,
        message:
          caught instanceof Error ? caught.message : "The price coach could not load guidance.",
      });
    } finally {
      setLoading(false);
    }
  }

  const currentPriceDelta =
    request.currentPrice && result?.medianPrice
      ? Math.round(((request.currentPrice - result.medianPrice) / result.medianPrice) * 1000) / 10
      : null;

  return (
    <section className="ai-price-coach" aria-labelledby="ai-price-coach-heading">
      <div className="ai-price-coach-head">
        <div>
          <h3 id="ai-price-coach-heading">AI Rent Price Coach</h3>
          <p>Compare your asking price with similar published listings.</p>
        </div>
        <button
          type="button"
          className="button secondary"
          onClick={() => void getAdvice()}
          disabled={loading || !ready}
          aria-busy={loading}
        >
          {loading ? "Checking prices…" : "Get price guidance"}
        </button>
      </div>
      {!request.city.trim() && (
        <p className="ai-price-coach-hint">Enter a city to compare prices.</p>
      )}
      {needsSessionLength && (
        <p className="ai-price-coach-hint">
          Enter the session length to compare session prices fairly.
        </p>
      )}
      {error && (
        <p className="ai-price-coach-error" role="alert">
          {error}
        </p>
      )}

      {result && !result.sufficientData && (
        <p className="ai-price-coach-result" role="status">
          Only {result.comparableCount} comparable published listings were found for this{" "}
          {result.locationScope === "AREA" ? "area" : "city"}. At least three are needed for a
          reliable range.
        </p>
      )}

      {result?.sufficientData && (
        <div className="ai-price-coach-result" role="status" aria-live="polite">
          <p className="ai-price-coach-summary">
            Based on {result.comparableCount} published asking prices in{" "}
            {result.locationScope === "AREA" && request.area ? request.area : request.city} (
            {result.basis.join(", ")}).
          </p>
          <dl className="ai-price-coach-stats">
            <div>
              <dt>Lower typical</dt>
              <dd>
                {formatPrice(result.lowerTypicalPrice)} / {result.unit}
              </dd>
            </div>
            <div>
              <dt>Typical</dt>
              <dd>
                {formatPrice(result.medianPrice)} / {result.unit}
              </dd>
            </div>
            <div>
              <dt>Upper typical</dt>
              <dd>
                {formatPrice(result.upperTypicalPrice)} / {result.unit}
              </dd>
            </div>
          </dl>
          {currentPriceDelta !== null && (
            <p className="ai-price-coach-position">
              Your entered price is{" "}
              {Math.abs(currentPriceDelta) < 1
                ? "close to the typical price"
                : `${Math.abs(currentPriceDelta)}% ${currentPriceDelta > 0 ? "above" : "below"} the typical price`}
              .
            </p>
          )}
          {result.insight && <p className="ai-price-coach-insight">{result.insight}</p>}
          <p className="ai-price-coach-hint">
            Asking prices only—not completed transactions. Base price excludes extra charges. This
            is guidance, not a formal valuation.
          </p>
          <button type="button" className="button" onClick={() => onUsePrice(result.medianPrice)}>
            Use typical price
          </button>
        </div>
      )}
    </section>
  );
}
