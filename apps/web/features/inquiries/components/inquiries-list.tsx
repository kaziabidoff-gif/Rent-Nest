"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ensureApiUser } from "../../../shared/api/auth-api";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Inquiry = {
  id: string;
  status: string;
  message: string;
  createdAt: string;
  listing: { title: string; city: string; area: string | null };
  customer: { firstName: string; lastName: string | null };
};
export function InquiriesList({ provider = false }: { provider?: boolean }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState<Inquiry[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Sign in again to view inquiries.");
    await ensureApiUser(token);
    const response = await fetch(`${apiUrl}/api/v1/inquiries${provider ? "/provider" : ""}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error?.message ?? "Could not load inquiries.");
    setItems(body.data);
  }, [getToken, provider]);
  useEffect(() => {
    if (isLoaded && isSignedIn)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- client-side fetch on mount/input change; state updates follow async work
      void load().catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Could not load inquiries."),
      );
  }, [isLoaded, isSignedIn, load]);
  if (!isLoaded) return <p>Loading inquiries…</p>;
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <Link href="/sign-in">Sign in</Link>
      </div>
    );
  if (error)
    return (
      <p className="panel" role="alert">
        {error}
      </p>
    );
  if (!items.length)
    return (
      <div className="panel">
        <h2>No inquiries yet</h2>
        <Link href="/listings?type=LONG_TERM">Explore long-term rentals</Link>
      </div>
    );
  return (
    <div className="inquiry-list">
      {items.map((item) => (
        <article className="panel" key={item.id}>
          <div className="eyebrow">{item.status}</div>
          <h2>
            <Link href={`${provider ? "/provider" : ""}/inquiries/${item.id}`}>
              {item.listing.title}
            </Link>
          </h2>
          <p>
            {item.listing.area ? `${item.listing.area}, ` : ""}
            {item.listing.city}
          </p>
          {provider && (
            <p>
              Customer: {item.customer.firstName} {item.customer.lastName ?? ""}
            </p>
          )}
          <p>{item.message}</p>
          <small>
            {new Date(item.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} ·
            Asia/Dhaka
          </small>
        </article>
      ))}
    </div>
  );
}
