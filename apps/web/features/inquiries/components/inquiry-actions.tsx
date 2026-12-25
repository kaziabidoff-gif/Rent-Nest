"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export function InquiryActions({ listingId }: { listingId: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [alreadyOpen, setAlreadyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setAlreadyOpen(false);
    setMessage("");
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      await ensureApiUser(token);
      const formData = new FormData(form);
      const response = await fetch(`${apiUrl}/api/v1/inquiries`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, message: formData.get("message") }),
      });
      const body = await response.json();
      setAlreadyOpen(body.error?.code === "INQUIRY_ALREADY_OPEN");
      if (!response.ok) throw new Error(body.error?.message ?? "Could not send your inquiry.");
      setMessage("Your inquiry was sent to the provider.");
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send your inquiry.");
    } finally {
      setSaving(false);
    }
  }
  if (!isLoaded) return <p>Loading inquiry form…</p>;
  if (!isSignedIn)
    return (
      <div>
        <p>Sign in to ask the provider about this property.</p>
        <Link className="button" href={`/sign-in?redirect_url=/listings/${listingId}`}>
          Sign in to inquire
        </Link>
      </div>
    );
  return (
    <form className="inquiry-form" onSubmit={submit}>
      <label htmlFor="inquiry-message">Your message</label>
      <textarea
        id="inquiry-message"
        name="message"
        minLength={1}
        maxLength={5000}
        rows={5}
        placeholder="Ask about the property, rent, or next steps…"
        required
      />
      <button className="button" type="submit" disabled={saving}>
        {saving ? "Sending…" : "Send inquiry"}
      </button>
      {error && (
        <p role="alert">
          {error} {alreadyOpen && <Link href="/dashboard/inquiries">View my inquiries</Link>}
        </p>
      )}
      {message && (
        <p role="status">
          {message} <Link href="/inquiries">View my inquiries</Link>
        </p>
      )}
    </form>
  );
}
