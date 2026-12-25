"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { ensureApiUser } from "@/shared/api/auth-api";
import { apiRequest } from "@/shared/api/client";

/** A home's street address, which the API only gives to people the owner has let in. */
export function StreetAddress({ listingId }: { listingId: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) return;
        await ensureApiUser(token);
        const found = await apiRequest<{ address: string | null }>(
          `/api/v1/listings/${listingId}/address`,
          token,
        );
        if (alive) setAddress(found.address);
      } catch {
        // The page already shows the area, so a failed check leaves it as it is.
      }
    })();
    return () => {
      alive = false;
    };
  }, [getToken, isLoaded, isSignedIn, listingId]);

  if (address) return <p>Street address: {address}</p>;
  return (
    <p className="muted">
      The street address is shown after the owner approves your visit or shares contacts with you.
    </p>
  );
}
