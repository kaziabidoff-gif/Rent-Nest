"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, type FormEvent } from "react";
import { AiDescriptionAssistant } from "../../listings/components/ai-description-assistant";
import { AiPriceCoach } from "../../listings/components/ai-price-coach";
import { LocationPicker } from "./location-picker";
import { MediaManager } from "../../listings/components/media-manager";
import { ApiError } from "../../../shared/api/client";
import { createLongTermListing, getMyListings, updateLongTermListing, type Listing, type ListingMediaItem, type LongTermListingPayload } from "../../listings/api";

const emptyForm:LongTermListingPayload={title:"",description:"",propertyType:"APARTMENT",address:"",city:"",area:"",latitude:"",longitude:"",price:"",bedrooms:0,bathrooms:0,floorAreaSqft:"",furnished:false,availableFrom:"",floorNumber:null,minimumLeaseMonths:null,securityDeposit:null};
const fields:Array<[keyof LongTermListingPayload,string,string]> = [["title","Title","text"],["description","Description","textarea"],["propertyType","Property type","select"],["address","Street address","text"],["city","City","text"],["area","Area / neighbourhood","text"],["latitude","Exact latitude","number"],["longitude","Exact longitude","number"],["price","Monthly rent (BDT)","number"],["bedrooms","Bedrooms","number"],["bathrooms","Bathrooms","number"],["floorAreaSqft","Floor area (sq ft)","number"],["availableFrom","Available from","date"],["floorNumber","Floor number (optional)","optional-number"],["minimumLeaseMonths","Minimum lease (months, optional)","optional-number"],["securityDeposit","Security deposit (optional)","optional-decimal"]];

function positiveNumber(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function toForm(listing: Listing): LongTermListingPayload {
  const details = listing.longTermDetails;
  return {
    title: listing.title, description: listing.description, propertyType: listing.propertyType, address: listing.address, city: listing.city, area: listing.area ?? "",
    latitude: listing.latitude ?? "", longitude: listing.longitude ?? "", price: String(listing.price), bedrooms: details?.bedrooms ?? 0, bathrooms: details?.bathrooms ?? 0,
    floorAreaSqft: details?.floorAreaSqft == null ? "" : String(details.floorAreaSqft), furnished: details?.furnished ?? false, availableFrom: details?.availableFrom?.slice(0, 10) ?? "",
    floorNumber: details?.floorNumber ?? null, minimumLeaseMonths: details?.minimumLeaseMonths ?? null, securityDeposit: details?.securityDeposit == null ? null : String(details.securityDeposit),
  };
}

/** Create (no `listingId`) or edit one long-term listing on its own page. Photos and videos appear once a draft exists. */
export function LongTermForm({ listingId }: { listingId?: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [form, setForm] = useState<LongTermListingPayload>(emptyForm);
  const [loading, setLoading] = useState(Boolean(listingId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const editing = listing?.id ?? listingId ?? null;
  const editable = !listing || listing.status === "DRAFT" || listing.status === "REJECTED";

  useEffect(() => {
    if (!listingId || !isLoaded || !isSignedIn) return;
    let alive = true;
    void (async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error("Your session has expired. Sign in again.");
        const found = (await getMyListings(token)).find((item) => item.id === listingId);
        if (!found) throw new Error("This listing was not found.");
        if (alive) { setListing(found); setForm(toForm(found)); }
      } catch (caught) {
        if (alive) setError(caught instanceof Error ? caught.message : "The listing could not be loaded.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [listingId, isLoaded, isSignedIn, getToken]);

  function updateField(key: keyof LongTermListingPayload, value: string | boolean) {
    setForm((current) => ({ ...current, [key]: key === "bedrooms" || key === "bathrooms" ? Number(value) : key === "floorNumber" || key === "minimumLeaseMonths" ? (value === "" ? null : Number(value)) : key === "securityDeposit" ? (value === "" ? null : value) : value }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice(""); setFieldErrors({});
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Sign in again.");
      if (editing) {
        await updateLongTermListing(token, editing, form);
        router.push("/host/listings?saved=updated");
      } else {
        const created = await createLongTermListing(token, form);
        // Photos and videos are added on the edit page of the new draft.
        router.push(`/host/listings/${created.id}/edit?created=1`);
      }
    } catch (caught) {
      if (caught instanceof ApiError) { setError(caught.message); setFieldErrors(Object.fromEntries(caught.details.map((item) => [item.field, item.message]))); }
      else setError(caught instanceof Error ? caught.message : "The listing could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status">Loading…</p>;
  return (
    <>
      <div className="provider-head"><div><Link href="/host/listings">← Back to your listings</Link><h1>{editing ? "Edit listing" : "New long-term listing"}</h1></div></div>
      {error && <p role="alert" className="provider-alert">{error}</p>}
      {notice && <p role="status" className="provider-success">{notice}</p>}
      <section className="provider-panel">
        <form className="provider-form" onSubmit={submit}>
          {fields.map(([key, label, kind]) => (
            <Fragment key={key}>
              {key === "description" && <AiDescriptionAssistant key={editing ?? "new"} form={form} onGenerated={(text) => updateField("description", text)} />}
              <label className={`field field-${key}`}>
                {label}
                {kind === "textarea" ? (
                  <textarea required value={String(form[key] ?? "")} onChange={(event) => updateField(key, event.target.value)} maxLength={key === "description" ? 10000 : undefined} />
                ) : kind === "select" ? (
                  <select value={String(form[key])} onChange={(event) => updateField(key, event.target.value)}>
                    {["APARTMENT", "HOUSE", "ROOM", "OFFICE", "HALL", "VENUE", "STAY", "OTHER"].map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
                  </select>
                ) : (
                  <input
                    type={kind === "optional-number" || kind === "optional-decimal" ? "number" : kind}
                    required={!kind.startsWith("optional")}
                    min={key === "latitude" ? -90 : key === "longitude" ? -180 : key === "floorNumber" ? undefined : 0}
                    max={key === "latitude" ? 90 : key === "longitude" ? 180 : undefined}
                    step={key === "latitude" || key === "longitude" ? "any" : key === "price" || key === "floorAreaSqft" || key === "securityDeposit" ? "0.01" : key === "floorNumber" || key === "minimumLeaseMonths" || key === "bedrooms" || key === "bathrooms" ? "1" : "any"}
                    value={String(form[key] ?? "")}
                    onChange={(event) => updateField(key, event.target.value)}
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
                    ...(positiveNumber(form.price) !== undefined ? { currentPrice: positiveNumber(form.price) } : {}),
                    bedrooms: form.bedrooms,
                    ...(positiveNumber(form.floorAreaSqft) !== undefined ? { floorAreaSqft: positiveNumber(form.floorAreaSqft) } : {}),
                  }}
                  onUsePrice={(price) => updateField("price", String(price))}
                />
              )}
              {key === "longitude" && <LocationPicker latitude={String(form.latitude ?? "")} longitude={String(form.longitude ?? "")} onPick={(latitude, longitude) => { updateField("latitude", latitude); updateField("longitude", longitude); }} />}
            </Fragment>
          ))}
          <label className="furnished-field"><input type="checkbox" checked={form.furnished} onChange={(event) => updateField("furnished", event.target.checked)} /> Furnished</label>
          {fieldErrors.furnished && <span className="field-error">{fieldErrors.furnished}</span>}
          <p className="muted provider-privacy">Exact coordinates are used for provider management. Public map discovery uses the listing’s public coordinates.</p>
          <div className="form-actions"><button className="button" disabled={saving}>{saving ? "Saving…" : editing ? "Update draft" : "Save as draft"}</button><Link className="button secondary" href="/host/listings">Cancel</Link></div>
        </form>
      </section>
      {editing && (
        <section tabIndex={-1} id="listing-media" className="media-section" aria-labelledby="listing-media-heading">
          <h2 id="listing-media-heading">Photos &amp; Videos</h2>
          <MediaManager key={editing} listingId={editing} media={listing?.media ?? []} editable={editable} onMediaChange={(media: ListingMediaItem[]) => setListing((current) => (current ? { ...current, media } : current))} />
        </section>
      )}
    </>
  );
}
