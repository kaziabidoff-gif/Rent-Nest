"use client";

import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { useAuth, useUser } from "@clerk/nextjs";
export function ProfileDetails() {
  const { t } = useT();
  const { isLoaded: authLoaded, isSignedIn } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  if (!authLoaded || !userLoaded)
    return (
      <div className="panel">
        <p>Loading your account…</p>
      </div>
    );
  if (!isSignedIn || !user)
    return (
      <div className="panel">
        <h1>Sign in required</h1>
        <p>Sign in to view your account.</p>
      </div>
    );
  return (
    <div className="panel">
      <div className="eyebrow">Your account</div>
      <h1>{user.fullName || "Rent & Nest member"}</h1>
      <p className="muted">{user.primaryEmailAddress?.emailAddress}</p>
      <p>
        Your Clerk session is active. Application permissions and roles are managed by the Rent &
        Nest API.
      </p>
      <p>
        <Link className="button secondary" href="/dashboard/saved">
          {t("nav.saved")}
        </Link>
      </p>
    </div>
  );
}
