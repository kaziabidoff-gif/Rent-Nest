"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { apiRequest, jsonBody } from "@/shared/api/client";
import { useAsk } from "@/shared/ui/confirm/confirm-box";

/** Lets anyone signed in tell the admins that something is wrong with a listing. */
export function ReportListing({ listingId }: { listingId: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const ask = useAsk();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function report() {
    const reason = await ask({
      title: "Report this listing",
      message: "An admin will look at it. The owner is not told who reported it.",
      label: "What is wrong? (at least 10 characters)",
      required: true,
      maxLength: 1000,
      confirmLabel: "Send report",
      danger: true,
    });
    if (reason === null) return;
    setMessage("");
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await ensureApiUser(token);
      await apiRequest("/api/v1/listing-reports", token, {
        method: "POST",
        body: jsonBody({ listingId, reason }),
      });
      setMessage("Report sent. Thank you.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The report could not be sent.");
    }
  }

  if (!isLoaded) return null;
  if (!isSignedIn)
    return (
      <p className="muted">
        <Link href={`/sign-in?redirect_url=/listings/${listingId}`}>Sign in</Link> to report this
        listing.
      </p>
    );
  return (
    <div>
      <button type="button" className="text-button" onClick={() => void report()}>
        Report this listing
      </button>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
