"use client";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, type FieldIssue } from "@/shared/api/client";
import { AiPriceCoach } from "@/features/price-coach/ai-price-coach";
import { createShortTermListing, updateShortTermListing } from "../venues.api";
import { getAmenities } from "@/features/listings/listings.api";
import {
  type Amenity,
  type DurationUnit,
  type ExtraChargeType,
  type PricingUnit,
  type ShortTermCategory,
} from "@/features/listings/listings.types";
import {
  CATEGORY_LABELS,
  CHARGE_TYPE_LABELS,
  DURATION_UNIT_LABELS,
  DURATION_UNITS_BY_PRICING_UNIT,
  MAX_DURATION_BY_UNIT,
  PRICING_UNIT_LABELS,
} from "@/features/listings/listing-format";
import {
  type ChargeRow,
  type FormState,
  type Intent,
  type VenueFormProps,
  CATEGORY_OPTIONS,
  PRICING_OPTIONS,
  CHARGE_OPTIONS,
  emptyState,
  stateFromListing,
  toPayload,
} from "./venue-form-state";
import { FieldError } from "./field-error";
import { LocationPicker } from "@/features/map/components/location-picker";

function positiveNumber(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function positiveInteger(value: string): number | undefined {
  const parsed = positiveNumber(value);
  return parsed !== undefined && Number.isInteger(parsed) ? parsed : undefined;
}

export function VenueForm(props: VenueFormProps) {
  const { getToken } = useAuth();
  const router = useRouter();
  const listing = props.mode === "edit" ? props.listing : null;
  const [state, setState] = useState<FormState>(() =>
    listing ? stateFromListing(listing) : emptyState(),
  );
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [amenityState, setAmenityState] = useState<"loading" | "ready" | "error">("loading");
  const [submitting, setSubmitting] = useState<Intent | null>(null);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const nextChargeKey = useRef(state.extraCharges.length);

  useEffect(() => {
    let cancelled = false;
    getAmenities()
      .then((items) => {
        if (!cancelled) {
          setAmenities(items);
          setAmenityState("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setAmenityState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((current) => ({ ...current, [key]: value }));
  }

  /** Keeps the duration unit one the new price can be charged by; the API refuses other pairs. */
  function updatePricingUnit(pricingUnit: PricingUnit) {
    setState((current) => {
      const allowed = DURATION_UNITS_BY_PRICING_UNIT[pricingUnit];
      if (allowed.includes(current.durationUnit)) return { ...current, pricingUnit };
      return {
        ...current,
        pricingUnit,
        durationUnit: allowed[0],
        minimumDuration: "1",
        maximumDuration: "",
      };
    });
  }

  function updateCharge(key: number, changes: Partial<ChargeRow>) {
    setState((current) => ({
      ...current,
      extraCharges: current.extraCharges.map((row) =>
        row.key === key ? { ...row, ...changes } : row,
      ),
    }));
  }

  function addCharge() {
    const key = nextChargeKey.current++;
    setState((current) => ({
      ...current,
      extraCharges: [
        ...current.extraCharges,
        { key, name: "", amount: "", chargeType: "FLAT", isMandatory: false },
      ],
    }));
  }

  function removeCharge(key: number) {
    setState((current) => ({
      ...current,
      extraCharges: current.extraCharges.filter((row) => row.key !== key),
    }));
  }

  function toggleAmenity(id: string) {
    setState((current) => ({
      ...current,
      amenityIds: current.amenityIds.includes(id)
        ? current.amenityIds.filter((item) => item !== id)
        : [...current.amenityIds, id],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const intent = (submitter?.getAttribute("value") ?? "save") as Intent;
    setSubmitting(intent);
    setIssues([]);
    setFormError(null);
    try {
      const token = await getToken();
      if (!token)
        throw new ApiError(
          401,
          "UNAUTHENTICATED",
          "Your session has expired. Please sign in again.",
        );
      const payload = toPayload(state);
      if (props.mode === "create") {
        await createShortTermListing(
          token,
          payload,
          intent === "review" ? "PENDING_REVIEW" : "DRAFT",
        );
        router.push(`/host/venues?saved=${intent === "review" ? "submitted" : "draft"}`);
        return;
      }
      const saved = await updateShortTermListing(
        token,
        props.listing.id,
        intent === "review" ? { ...payload, status: "PENDING_REVIEW" } : payload,
      );
      props.onSaved(saved, intent === "review" ? "Submitted for review." : "Changes saved.");
    } catch (error) {
      if (error instanceof ApiError) {
        setIssues(error.details);
        setFormError(
          error.details.length > 0 ? "Please fix the highlighted fields." : error.message,
        );
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(null);
    }
  }

  const maxDuration = MAX_DURATION_BY_UNIT[state.durationUnit];
  const durationWord = DURATION_UNIT_LABELS[state.durationUnit].toLowerCase();
  const canSubmitForReview =
    !listing || listing.status === "DRAFT" || listing.status === "REJECTED";
  const busy = submitting !== null;

  return (
    <form className="venue-form" onSubmit={handleSubmit}>
      {formError && (
        <div className="form-banner error" role="alert">
          {formError}
        </div>
      )}
      {listing?.status === "PUBLISHED" && (
        <div className="form-banner">
          This listing is live. Saving changes sends it back for review, and it is hidden from
          search until approved again.
        </div>
      )}

      <fieldset className="panel">
        <legend>Basics</legend>
        <label htmlFor="title">Listing title</label>
        <input
          id="title"
          required
          minLength={5}
          maxLength={191}
          value={state.title}
          onChange={(e) => update("title", e.target.value)}
          placeholder="e.g. Green Field Futsal Turf"
        />
        <FieldError issues={issues} field="title" />

        <label htmlFor="category">Category</label>
        <select
          id="category"
          value={state.category}
          onChange={(e) => update("category", e.target.value as ShortTermCategory)}
        >
          {CATEGORY_OPTIONS.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>
        <FieldError issues={issues} field="category" />

        <label htmlFor="description">Description</label>
        <textarea
          id="description"
          required
          minLength={20}
          maxLength={5000}
          rows={5}
          value={state.description}
          onChange={(e) => update("description", e.target.value)}
          placeholder="What makes this space great? (at least 20 characters)"
        />
        <FieldError issues={issues} field="description" />

        <label htmlFor="coverPhotoUrl">Cover photo URL (optional)</label>
        <input
          id="coverPhotoUrl"
          type="url"
          inputMode="url"
          maxLength={2048}
          pattern="https://.+"
          value={state.coverPhotoUrl}
          onChange={(e) => update("coverPhotoUrl", e.target.value)}
          placeholder="https://images.unsplash.com/photo-…"
          aria-describedby="coverPhotoUrl-hint"
        />
        <p className="hint" id="coverPhotoUrl-hint">
          A link to a photo starting with https://. It is shown on listing cards and at the top of
          your listing. Leave it empty to remove it; uploaded photos are not affected.
        </p>
        <FieldError issues={issues} field="coverPhotoUrl" />
        {/^https:\/\/\S+$/.test(state.coverPhotoUrl.trim()) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="cover-preview"
            src={state.coverPhotoUrl.trim()}
            alt="Cover photo preview"
          />
        )}
      </fieldset>

      <fieldset className="panel">
        <legend>Location</legend>
        <label htmlFor="address">Address</label>
        <input
          id="address"
          required
          minLength={5}
          maxLength={500}
          value={state.address}
          onChange={(e) => update("address", e.target.value)}
        />
        <FieldError issues={issues} field="address" />
        <div className="form-row">
          <div>
            <label htmlFor="city">City</label>
            <input
              id="city"
              required
              minLength={2}
              maxLength={100}
              value={state.city}
              onChange={(e) => update("city", e.target.value)}
            />
            <FieldError issues={issues} field="city" />
          </div>
          <div>
            <label htmlFor="area">Area (optional)</label>
            <input
              id="area"
              maxLength={100}
              value={state.area}
              onChange={(e) => update("area", e.target.value)}
            />
            <FieldError issues={issues} field="area" />
          </div>
        </div>
        <p className="hint" role="status">
          {state.latitude && state.longitude
            ? `Map location set (${state.latitude}, ${state.longitude}). Guests only see an approximate position.`
            : "No map location yet. Without it, guests cannot find this place on the map."}
        </p>
        <LocationPicker
          latitude={state.latitude}
          longitude={state.longitude}
          onPick={(latitude, longitude) =>
            setState((current) => ({ ...current, latitude, longitude }))
          }
        />
        <FieldError issues={issues} field="latitude" />
      </fieldset>

      <fieldset className="panel">
        <legend>Pricing</legend>
        <div className="form-row">
          <div>
            <label htmlFor="price">Price (BDT)</label>
            <input
              id="price"
              required
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              value={state.price}
              onChange={(e) => update("price", e.target.value)}
            />
            <FieldError issues={issues} field="price" />
          </div>
          <div>
            <label htmlFor="pricingUnit">Charged</label>
            <select
              id="pricingUnit"
              value={state.pricingUnit}
              onChange={(e) => updatePricingUnit(e.target.value as PricingUnit)}
            >
              {PRICING_OPTIONS.map((unit) => (
                <option key={unit} value={unit}>
                  {PRICING_UNIT_LABELS[unit]}
                </option>
              ))}
            </select>
            <FieldError issues={issues} field="pricingUnit" />
          </div>
          {state.pricingUnit === "SESSION" && (
            <div>
              <label htmlFor="sessionDurationMinutes">Session length (minutes)</label>
              <input
                id="sessionDurationMinutes"
                required
                type="number"
                min={15}
                max={2880}
                step={1}
                value={state.sessionDurationMinutes}
                onChange={(e) => update("sessionDurationMinutes", e.target.value)}
              />
              <FieldError issues={issues} field="sessionDurationMinutes" />
            </div>
          )}
        </div>
        <AiPriceCoach
          request={{
            listingType: "SHORT_TERM",
            city: state.city,
            ...(state.area.trim() ? { area: state.area } : {}),
            ...(positiveNumber(state.price) !== undefined
              ? { currentPrice: positiveNumber(state.price) }
              : {}),
            category: state.category,
            pricingUnit: state.pricingUnit,
            durationUnit: state.durationUnit,
            ...(positiveInteger(state.sessionDurationMinutes) !== undefined
              ? { sessionDurationMinutes: positiveInteger(state.sessionDurationMinutes) }
              : {}),
            ...(positiveInteger(state.capacity) !== undefined
              ? { capacity: positiveInteger(state.capacity) }
              : {}),
          }}
          onUsePrice={(price) => update("price", String(price))}
        />

        <div className="subsection-head">
          <h3>Extra charges</h3>
          <button
            type="button"
            className="button secondary small"
            onClick={addCharge}
            disabled={state.extraCharges.length >= 20}
          >
            + Add charge
          </button>
        </div>
        <FieldError issues={issues} field="extraCharges" />
        {state.extraCharges.length === 0 && (
          <p className="muted">
            No extra charges. Add things like cleaning fees, decoration or floodlights.
          </p>
        )}
        {state.extraCharges.map((row, index) => (
          <div className="charge-row" key={row.key}>
            <div>
              <label htmlFor={`charge-name-${row.key}`}>Name</label>
              <input
                id={`charge-name-${row.key}`}
                required
                maxLength={100}
                value={row.name}
                onChange={(e) => updateCharge(row.key, { name: e.target.value })}
              />
              <FieldError issues={issues} field={`extraCharges[${index}].name`} />
            </div>
            <div>
              <label htmlFor={`charge-amount-${row.key}`}>Amount (BDT)</label>
              <input
                id={`charge-amount-${row.key}`}
                required
                type="number"
                min="0"
                step="0.01"
                value={row.amount}
                onChange={(e) => updateCharge(row.key, { amount: e.target.value })}
              />
              <FieldError issues={issues} field={`extraCharges[${index}].amount`} />
            </div>
            <div>
              <label htmlFor={`charge-type-${row.key}`}>Type</label>
              <select
                id={`charge-type-${row.key}`}
                value={row.chargeType}
                onChange={(e) =>
                  updateCharge(row.key, { chargeType: e.target.value as ExtraChargeType })
                }
              >
                {CHARGE_OPTIONS.map((type) => (
                  <option key={type} value={type}>
                    {CHARGE_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={row.isMandatory}
                onChange={(e) => updateCharge(row.key, { isMandatory: e.target.checked })}
              />{" "}
              Mandatory
            </label>
            <button
              type="button"
              className="link-button"
              onClick={() => removeCharge(row.key)}
              aria-label={`Remove extra charge ${row.name || index + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
      </fieldset>

      <fieldset className="panel">
        <legend>Capacity and duration</legend>
        <div className="form-row">
          <div>
            <label htmlFor="capacity">Capacity (people)</label>
            <input
              id="capacity"
              required
              type="number"
              min={1}
              step={1}
              value={state.capacity}
              onChange={(e) => update("capacity", e.target.value)}
            />
            <FieldError issues={issues} field="capacity" />
          </div>
          <div>
            <label htmlFor="durationUnit">Booking duration measured in</label>
            <select
              id="durationUnit"
              value={state.durationUnit}
              onChange={(e) => update("durationUnit", e.target.value as DurationUnit)}
            >
              {DURATION_UNITS_BY_PRICING_UNIT[state.pricingUnit].map((unit) => (
                <option key={unit} value={unit}>
                  {DURATION_UNIT_LABELS[unit]}
                </option>
              ))}
            </select>
            <FieldError issues={issues} field="durationUnit" />
          </div>
        </div>
        {state.pricingUnit === "SESSION" ? (
          <p className="hint">Guests book one session at a time, using the session length above.</p>
        ) : (
          <div className="form-row">
            <div>
              <label htmlFor="minimumDuration">Minimum ({durationWord})</label>
              <input
                id="minimumDuration"
                required
                type="number"
                min={1}
                max={maxDuration}
                step={1}
                value={state.minimumDuration}
                onChange={(e) => update("minimumDuration", e.target.value)}
              />
              <FieldError issues={issues} field="minimumDuration" />
            </div>
            <div>
              <label htmlFor="maximumDuration">Maximum ({durationWord})</label>
              <input
                id="maximumDuration"
                required
                type="number"
                min={1}
                max={maxDuration}
                step={1}
                value={state.maximumDuration}
                onChange={(e) => update("maximumDuration", e.target.value)}
                aria-describedby="maximumDuration-hint"
              />
              <p className="hint" id="maximumDuration-hint">
                Up to 2 days ({maxDuration} {durationWord}).
              </p>
              <FieldError issues={issues} field="maximumDuration" />
            </div>
          </div>
        )}
        <div className="form-row">
          <div>
            <label htmlFor="checkInTime">Check-in / start time (optional)</label>
            <input
              id="checkInTime"
              type="time"
              value={state.checkInTime}
              onChange={(e) => update("checkInTime", e.target.value)}
            />
            <FieldError issues={issues} field="checkInTime" />
          </div>
          <div>
            <label htmlFor="checkOutTime">Check-out / end time (optional)</label>
            <input
              id="checkOutTime"
              type="time"
              value={state.checkOutTime}
              onChange={(e) => update("checkOutTime", e.target.value)}
            />
            <FieldError issues={issues} field="checkOutTime" />
          </div>
        </div>
      </fieldset>

      <fieldset className="panel">
        <legend>Facilities</legend>
        {amenityState === "loading" && <p className="muted">Loading facilities…</p>}
        {amenityState === "error" && (
          <p className="field-error">
            Facilities could not be loaded. You can still save and add them later.
          </p>
        )}
        {amenityState === "ready" && amenities.length === 0 && (
          <p className="muted">No facilities are available yet.</p>
        )}
        <div className="amenity-grid">
          {amenities.map((amenity) => (
            <label className="checkbox" key={amenity.id}>
              <input
                type="checkbox"
                checked={state.amenityIds.includes(amenity.id)}
                onChange={() => toggleAmenity(amenity.id)}
              />{" "}
              {amenity.name}
            </label>
          ))}
        </div>
        <FieldError issues={issues} field="amenityIds" />
      </fieldset>

      <fieldset className="panel">
        <legend>Rules and cancellation</legend>
        <label htmlFor="rules">House rules (one per line)</label>
        <textarea
          id="rules"
          rows={4}
          value={state.rulesText}
          onChange={(e) => update("rulesText", e.target.value)}
          placeholder={"No smoking\nNo outside food"}
        />
        <FieldError issues={issues} field="rules" />
        {issues
          .filter((issue) => issue.field.startsWith("rules["))
          .map((issue) => (
            <p className="field-error" key={issue.field}>
              {issue.message}
            </p>
          ))}

        <label htmlFor="cancellationPolicy">Cancellation policy (optional)</label>
        <textarea
          id="cancellationPolicy"
          rows={3}
          maxLength={2000}
          value={state.cancellationPolicy}
          onChange={(e) => update("cancellationPolicy", e.target.value)}
        />
        <FieldError issues={issues} field="cancellationPolicy" />
      </fieldset>

      <div className="form-actions">
        {props.mode === "create" ? (
          <button
            className="button secondary"
            type="submit"
            name="intent"
            value="draft"
            disabled={busy}
          >
            {submitting === "draft" ? "Saving…" : "Save as draft"}
          </button>
        ) : (
          <button
            className="button secondary"
            type="submit"
            name="intent"
            value="save"
            disabled={busy}
          >
            {submitting === "save" ? "Saving…" : "Save changes"}
          </button>
        )}
        {canSubmitForReview && (
          <button className="button" type="submit" name="intent" value="review" disabled={busy}>
            {submitting === "review" ? "Submitting…" : "Submit for review"}
          </button>
        )}
      </div>
    </form>
  );
}
