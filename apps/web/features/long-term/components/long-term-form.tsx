"use client";

import { useConfirm } from "@/shared/ui/confirm/confirm-box";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { AiDescriptionAssistant } from "@/features/ai-description/ai-description-assistant";
import { AiPriceCoach } from "@/features/price-coach/ai-price-coach";
import { LocationPicker } from "@/features/map/components/location-picker";
import { MediaManager } from "@/features/media/components/media-manager";
import { ApiError } from "@/shared/api/client";
import {
  createLongTermListing,
  getMyListings,
  submitLongTermListingForReview,
  updateLongTermListing,
  type LongTermListingPayload,
} from "../long-term.api";
import { type Listing, type ListingMediaItem } from "@/features/listings/listings.types";

const emptyForm: LongTermListingPayload = {
  title: "",
  description: "",
  propertyType: "APARTMENT",
  address: "",
  city: "",
  area: "",
  latitude: "",
  longitude: "",
  price: "",
  bedrooms: 0,
  bathrooms: 0,
  floorAreaSqft: "",
  furnished: false,
  availableFrom: "",
  floorNumber: null,
  minimumLeaseMonths: 1,
  securityDeposit: null,
};
const fields: Array<[keyof LongTermListingPayload, string, string]> = [
  ["title", "Title", "text"],
  ["description", "Description", "textarea"],
  ["propertyType", "Property type", "select"],
  ["address", "Street address", "text"],
  ["city", "City", "text"],
  ["area", "Area / neighbourhood", "text"],
  ["latitude", "Exact latitude", "number"],
  ["longitude", "Exact longitude", "number"],
  ["price", "Monthly rent (BDT)", "number"],
  ["bedrooms", "Bedrooms", "number"],
  ["bathrooms", "Bathrooms", "number"],
  ["floorAreaSqft", "Floor area (sq ft)", "number"],
  ["availableFrom", "Available from", "date"],
  ["floorNumber", "Floor number (optional)", "optional-number"],
  ["minimumLeaseMonths", "Minimum lease (months, optional)", "optional-number"],
  ["securityDeposit", "Security deposit (optional)", "optional-decimal"],
];

function positiveNumber(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/** Shows the owner's latest answers, including the ones still waiting for an admin. */
function toForm(listing: Listing): LongTermListingPayload {
  const details = listing.longTermDetails;
  const change = listing.pendingChange;
  return {
    title: listing.title,
    description: listing.description,
    propertyType: listing.propertyType,
    address: change?.address ?? listing.address,
    city: change?.city ?? listing.city,
    area: change?.area ?? listing.area ?? "",
    latitude: change?.latitude ?? listing.latitude ?? "",
    longitude: change?.longitude ?? listing.longitude ?? "",
    price: String(change?.price ?? listing.price),
    bedrooms: details?.bedrooms ?? 0,
    bathrooms: details?.bathrooms ?? 0,
    floorAreaSqft: details?.floorAreaSqft == null ? "" : String(details.floorAreaSqft),
    furnished: details?.furnished ?? false,
    availableFrom: details?.availableFrom?.slice(0, 10) ?? "",
    floorNumber: details?.floorNumber ?? null,
    minimumLeaseMonths: details?.minimumLeaseMonths ?? null,
    securityDeposit: details?.securityDeposit == null ? null : String(details.securityDeposit),
  };
}

/** Create (no `listingId`) or edit one long-term listing on its own page. Photos and videos appear once a draft exists. */
export function LongTermForm({ listingId }: { listingId?: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const confirm = useConfirm();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [form, setForm] = useState<LongTermListingPayload>(emptyForm);
  const [loading, setLoading] = useState(Boolean(listingId));
  const [saving, setSaving] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const editing = listing?.id ?? listingId ?? null;
  const draft = !listing || listing.status === "DRAFT" || listing.status === "REJECTED";
  const approved = !draft && listing.status !== "PENDING_REVIEW" && listing.status !== "HIDDEN";
  const editable = draft || approved;

  useEffect(() => {
    if (!listingId || !isLoaded || !isSignedIn) return;
    let alive = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Your session has expired. Sign in again.");
        const found = (await getMyListings(token)).find((item) => item.id === listingId);
        if (!found) throw new Error("This listing was not found.");
        if (alive) {
          setListing(found);
          setForm(toForm(found));
        }
      } catch (caught) {
        if (alive)
          setError(caught instanceof Error ? caught.message : "The listing could not be loaded.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [listingId, isLoaded, isSignedIn, getToken]);

  function updateField(key: keyof LongTermListingPayload, value: string | boolean) {
    setForm((current) => ({
      ...current,
      [key]:
        key === "bedrooms" || key === "bathrooms"
          ? Number(value)
          : key === "floorNumber" || key === "minimumLeaseMonths"
            ? value === ""
              ? null
              : Number(value)
            : key === "securityDeposit"
              ? value === ""
                ? null
                : value
              : value,
    }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
  }

  /** A photo change on a live home also changes what is waiting for approval. */
  async function showMedia(media: ListingMediaItem[]) {
    setListing((current) => (current ? { ...current, media } : current));
    if (!approved) return;
    const token = await getToken();
    if (!token) return;
    const found = (await getMyListings(token)).find((item) => item.id === editing);
    if (found) setListing(found);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // "Submit for review" is a second submit button, so browser validation of required fields still runs first.
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const forReview = Boolean(editing) && submitter?.value === "review";
    if (
      forReview &&
      !(await confirm({
        title: "Submit this listing for review?",
        message: "You won't be able to edit it while an admin reviews it.",
        confirmLabel: "Submit for review",
      }))
    )
      return;
    setSaving(true);
    setSubmittingReview(forReview);
    setError("");
    setNotice("");
    setFieldErrors({});
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      if (editing) {
        // Save first so the admin reviews exactly what is on screen.
        await updateLongTermListing(token, editing, form);
        if (forReview) {
          await submitLongTermListingForReview(token, editing);
          router.push("/host/listings?saved=submitted");
        } else {
          router.push("/host/listings?saved=updated");
        }
      } else {
        const created = await createLongTermListing(token, form);
        // Photos and videos are added on the edit page of the new draft.
        router.push(`/host/listings/${created.id}/edit?created=1`);
      }
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        setFieldErrors(
          Object.fromEntries(caught.details.map((item) => [item.field, item.message])),
        );
      } else setError(caught instanceof Error ? caught.message : "The listing could not be saved.");
    } finally {
      setSaving(false);
      setSubmittingReview(false);
    }
  }

  if (loading) return <p role="status">Loading…</p>;
  return (
    <>
      <div className="provider-head">
        <div>
          <Link href="/host/listings">← Back to your listings</Link>
          <h1>{editing ? "Edit listing" : "New long-term listing"}</h1>
        </div>
      </div>
      {error && (
        <p role="alert" className="provider-alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="provider-success">
          {notice}
        </p>
      )}
      {approved && (
        <p className="muted" role="note">
          A new price, address or photo is checked by an admin first, and visitors see the old one
          until then. Other changes show at once.
        </p>
      )}
      <section className="provider-panel">
        <form className="provider-form" onSubmit={submit}>
          {fields.map(([key, label, kind]) => (
            <Fragment key={key}>
              {key === "description" && (
                <AiDescriptionAssistant
                  key={editing ?? "new"}
                  form={form}
                  onGenerated={(text) => updateField("description", text)}
                />
              )}
              <label className={`field field-${key}`}>
                {label}
                {kind === "textarea" ? (
                  <textarea
                    required
                    value={String(form[key] ?? "")}
                    onChange={(e) => updateField(key, e.target.value)}
                    maxLength={key === "description" ? 10000 : undefined}
                  />
                ) : kind === "select" ? (
                  <select
                    value={String(form[key])}
                    onChange={(e) => updateField(key, e.target.value)}
                  >
                    {["APARTMENT", "HOUSE", "ROOM", "OFFICE", "HALL", "VENUE", "STAY", "OTHER"].map(
                      (type) => (
                        <option key={type} value={type}>
                          {type.replaceAll("_", " ")}
                        </option>
                      ),
                    )}
                  </select>
                ) : (
                  <input
                    type={
                      kind === "optional-number" || kind === "optional-decimal" ? "number" : kind
                    }
                    required={!kind.startsWith("optional")}
                    min={
                      key === "latitude"
                        ? -90
                        : key === "longitude"
                          ? -180
                          : key === "floorNumber"
                            ? undefined
                            : key === "minimumLeaseMonths"
                              ? 1
                              : 0
                    }
                    max={key === "latitude" ? 90 : key === "longitude" ? 180 : undefined}
                    step={
                      key === "latitude" || key === "longitude"
                        ? "any"
                        : key === "price" || key === "floorAreaSqft" || key === "securityDeposit"
                          ? "0.01"
                          : key === "floorNumber" ||
                              key === "minimumLeaseMonths" ||
                              key === "bedrooms" ||
                              key === "bathrooms"
                            ? "1"
                            : "any"
                    }
                    value={String(form[key] ?? "")}
                    onChange={(e) => updateField(key, e.target.value)}
                  />
                )}
                {fieldErrors[key] && <span className="field-error">{fieldErrors[key]}</span>}
              </label>
              {key === "price" && (
                <AiPriceCoach
                  request={{
                    listingType: "LONG_TERM",
                    propertyType: form.propertyType,
                    city: form.city,
                    ...(form.area.trim() ? { area: form.area } : {}),
                    ...(positiveNumber(form.price) !== undefined
                      ? { currentPrice: positiveNumber(form.price) }
                      : {}),
                    bedrooms: form.bedrooms,
                    ...(positiveNumber(form.floorAreaSqft) !== undefined
                      ? { floorAreaSqft: positiveNumber(form.floorAreaSqft) }
                      : {}),
                  }}
                  onUsePrice={(price) => updateField("price", String(price))}
                />
              )}
              {key === "longitude" && (
                <LocationPicker
                  latitude={String(form.latitude ?? "")}
                  longitude={String(form.longitude ?? "")}
                  onPick={(lat, lng) => {
                    updateField("latitude", lat);
                    updateField("longitude", lng);
                  }}
                />
              )}
            </Fragment>
          ))}
          <label className="furnished-field">
            <input
              type="checkbox"
              checked={form.furnished}
              onChange={(e) => updateField("furnished", e.target.checked)}
            />{" "}
            Furnished
          </label>
          {fieldErrors.furnished && <span className="field-error">{fieldErrors.furnished}</span>}
          <p className="muted provider-privacy">
            Exact coordinates are used for provider management. Public map discovery uses the
            listing’s public coordinates.
          </p>
          <div className="form-actions">
            <button className="button" type="submit" name="intent" value="save" disabled={saving}>
              {saving && !submittingReview
                ? "Saving…"
                : !editing
                  ? "Save as draft"
                  : approved
                    ? "Save changes"
                    : "Update draft"}
            </button>
            {editing && draft && (
              <button
                className="button secondary"
                type="submit"
                name="intent"
                value="review"
                disabled={saving}
              >
                {submittingReview
                  ? "Submitting…"
                  : listing?.status === "REJECTED"
                    ? "Resubmit for review"
                    : "Submit for review"}
              </button>
            )}
            <Link className="button secondary" href="/host/listings">
              Cancel
            </Link>
          </div>
        </form>
      </section>
      {editing && (
        <section
          tabIndex={-1}
          id="listing-media"
          className="media-section"
          aria-labelledby="listing-media-heading"
        >
          <h2 id="listing-media-heading">Photos &amp; Videos</h2>
          <MediaManager
            key={editing}
            listingId={editing}
            media={listing?.media ?? []}
            editable={editable}
            live={approved}
            removedMediaIds={listing?.pendingChange?.removedMediaIds}
            onMediaChange={(media: ListingMediaItem[]) => void showMedia(media)}
          />
        </section>
      )}
    </>
  );
}
