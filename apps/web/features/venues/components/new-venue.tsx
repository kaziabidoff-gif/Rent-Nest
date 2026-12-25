"use client";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { VenueForm } from "./venue-form";

export function NewVenue() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded)
    return (
      <div className="panel">
        <p>Loading your account…</p>
      </div>
    );
  if (!isSignedIn)
    return (
      <div className="panel">
        <h2>Sign in required</h2>
        <p>Sign in to list a venue or stay.</p>
        <Link className="button" href="/sign-in">
          Sign in
        </Link>
      </div>
    );
  return <VenueForm mode="create" />;
}
