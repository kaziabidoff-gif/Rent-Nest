"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "../../../shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Detail = {
  id: string;
  status: string;
  listing: { title: string; city: string; area: string | null };
  messages: Array<{
    id: string;
    message: string;
    createdAt: string;
    sender: { id: string; firstName: string; lastName: string | null };
  }>;
};
export function InquiryDetail({ id, provider = false }: { id: string; provider?: boolean }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Sign in again to view this inquiry.");
    await ensureApiUser(token);
    const response = await fetch(`${apiUrl}/api/v1/inquiries/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "Could not load this inquiry.");
    setDetail(body.data);
  }, [getToken, id]);
  useEffect(() => {
    if (isLoaded && isSignedIn)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
      void load().catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Could not load this inquiry."),
      );
  }, [isLoaded, isSignedIn, load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = new FormData(form).get("message");
    setSending(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/inquiries/${id}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not send your message.");
      setDetail(body.data);
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send your message.");
    } finally {
      setSending(false);
    }
  }
  async function closeInquiry() {
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(`${apiUrl}/api/v1/inquiries/provider/${id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CLOSED" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? "Could not close this inquiry.");
      setDetail(body.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not close this inquiry.");
    }
  }
  if (!isLoaded) return <p>Loading inquiry…</p>;
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <Link href="/sign-in">Sign in</Link>
      </div>
    );
  if (error && !detail)
    return (
      <div className="panel" role="alert">
        {error}
      </div>
    );
  if (!detail) return <p>Loading inquiry…</p>;
  return (
    <article className="panel">
      <div className="eyebrow">{detail.status}</div>
      <h1>{detail.listing.title}</h1>
      <p>
        {detail.listing.area ? `${detail.listing.area}, ` : ""}
        {detail.listing.city}
      </p>
      <section className="message-thread" aria-label="Inquiry messages">
        {detail.messages.map((item) => (
          <div className="thread-message" key={item.id}>
            <strong>
              {item.sender.firstName} {item.sender.lastName ?? ""}
            </strong>
            <p>{item.message}</p>
            <small>
              {new Date(item.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} ·
              Asia/Dhaka
            </small>
          </div>
        ))}
      </section>
      {error && <p role="alert">{error}</p>}
      {detail.status !== "CLOSED" ? (
        <>
          <form className="inquiry-form" onSubmit={submit}>
            <label htmlFor="reply-message">
              {provider ? "Reply to customer" : "Send a message"}
            </label>
            <textarea id="reply-message" name="message" rows={4} maxLength={5000} required />
            <button className="button" disabled={sending}>
              {sending ? "Sending…" : "Send message"}
            </button>
          </form>
          {provider && (
            <button className="button secondary" type="button" onClick={() => void closeInquiry()}>
              Close inquiry
            </button>
          )}
        </>
      ) : (
        <p>This inquiry is closed.</p>
      )}
      <p>
        <Link href={provider ? "/provider/inquiries" : "/inquiries"}>Back to inquiries</Link>
      </p>
    </article>
  );
}
