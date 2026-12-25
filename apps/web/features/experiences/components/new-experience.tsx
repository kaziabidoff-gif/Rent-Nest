"use client";
import { useRouter } from "next/navigation";
import { useHostListings } from "@/features/host/components/host-listings";
import { ExperienceForm } from "./experience-form";

/** After the first save the host continues on the edit page, where the weekly times are set. */
export function NewExperience() {
  const router = useRouter();
  const { retry: refreshListings } = useHostListings();
  return (
    <ExperienceForm
      onSaved={(listing) => {
        refreshListings();
        router.push(`/host/experiences/${listing.id}/edit?saved=1`);
      }}
    />
  );
}
