"use client";
import { useAuth } from "@clerk/nextjs";
import { useRef, useState, type FormEvent } from "react";
import { ApiError, type FieldIssue } from "@/shared/api/client";
import { LocationPicker } from "@/features/map/components/location-picker";
import { createExperience, updateExperience } from "../experiences.api";
import { type ExperienceCategory, type Listing } from "@/features/listings/listings.types";
import { EXPERIENCE_CATEGORY_LABELS, formatMinutes } from "@/features/listings/listing-format";
import { FieldError } from "@/features/venues/components/field-error";
import {
  CUTOFF_OPTIONS,
  emptyExperience,
  experienceFromListing,
  experiencePayload,
  LIST_FIELDS,
  type ExperienceFormState,
  type StepRow,
} from "./experience-form-state";
import "../experiences.css";

type Intent = "draft" | "review" | "save";
type Props = { listing?: Listing; onSaved: (listing: Listing, message: string) => void };
type TextField = Exclude<keyof ExperienceFormState, "itinerary" | "category">;

const DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600, 720];
const MAX_STEPS = 12;
const LIST_COPY: Record<(typeof LIST_FIELDS)[number], [label: string, placeholder: string]> = {
  languages: ["Languages you speak", "Bangla\nEnglish"],
  included: ["Included in the price (optional)", "All tastings\nBottled water"],
  notIncluded: ["Not included (optional)", "Transport to the meeting point"],
  whatToBring: ["What to bring (optional)", "Comfortable shoes"],
  restrictions: [
    "Limits guests should know (optional)",
    "Some dishes contain nuts\nNot suitable for under 12s",
  ],
};

/** One form for creating and editing an experience. Weekly times are set separately, once it is saved. */
export function ExperienceForm({ listing, onSaved }: Props) {
  const { getToken } = useAuth();
  const [state, setState] = useState<ExperienceFormState>(() =>
    listing ? experienceFromListing(listing) : emptyExperience(),
  );
  const [submitting, setSubmitting] = useState<Intent | null>(null);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const nextKey = useRef(state.itinerary.length);
  const busy = submitting !== null;
  const planned = state.itinerary.reduce((sum, step) => sum + (Number(step.minutes) || 0), 0);
  const durations = DURATIONS.includes(Number(state.durationMinutes))
    ? DURATIONS
    : [...DURATIONS, Number(state.durationMinutes)].sort((a, b) => a - b);

  const update = <K extends keyof ExperienceFormState>(key: K, value: ExperienceFormState[K]) =>
    setState((current) => ({ ...current, [key]: value }));
  const updateStep = (key: number, changes: Partial<StepRow>) =>
    setState((current) => ({
      ...current,
      itinerary: current.itinerary.map((step) =>
        step.key === key ? { ...step, ...changes } : step,
      ),
    }));
  const bind = (field: TextField) => ({
    id: field,
    value: state[field],
    onChange: (event: { target: { value: string } }) => update(field, event.target.value),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent = ((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ??
      "save") as Intent;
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
      const payload = experiencePayload(state);
      const review = intent === "review";
      const saved = listing
        ? await updateExperience(
            token,
            listing.id,
            review ? { ...payload, status: "PENDING_REVIEW" } : payload,
          )
        : await createExperience(token, payload, review ? "PENDING_REVIEW" : "DRAFT");
      onSaved(saved, review ? "Submitted for review." : "Changes saved.");
    } catch (error) {
      if (error instanceof ApiError) {
        setIssues(error.details);
        setFormError(
          error.details.length > 0 ? "Please fix the highlighted fields." : error.message,
        );
      } else setFormError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <form className="venue-form" onSubmit={handleSubmit}>
      {listing?.status === "PUBLISHED" && (
        <div className="form-banner">
          This experience is live. Saving changes sends it back for review, and it is hidden from
          search until approved again.
        </div>
      )}

      <fieldset className="panel">
        <legend>The experience</legend>
        <label htmlFor="title">Title</label>
        <input
          {...bind("title")}
          required
          minLength={5}
          maxLength={191}
          placeholder="e.g. Old Dhaka food walk"
        />
        <FieldError issues={issues} field="title" />
        <label htmlFor="category">Category</label>
        <select
          id="category"
          value={state.category}
          onChange={(event) => update("category", event.target.value as ExperienceCategory)}
        >
          {Object.entries(EXPERIENCE_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label htmlFor="description">Description</label>
        <textarea
          {...bind("description")}
          required
          minLength={20}
          maxLength={5000}
          rows={5}
          placeholder="What makes it worth a guest's afternoon? (at least 20 characters)"
        />
        <FieldError issues={issues} field="description" />
        <label htmlFor="hostStory">About you</label>
        <textarea
          {...bind("hostStory")}
          required
          minLength={20}
          maxLength={2000}
          rows={4}
          placeholder="Why are you the right person to lead this? (at least 20 characters)"
        />
        <FieldError issues={issues} field="hostStory" />
        <label htmlFor="coverPhotoUrl">Cover photo URL (optional)</label>
        <input
          {...bind("coverPhotoUrl")}
          type="url"
          maxLength={2048}
          pattern="https://.+"
          placeholder="https://images.unsplash.com/photo-…"
        />
        <FieldError issues={issues} field="coverPhotoUrl" />
      </fieldset>

      <fieldset className="panel">
        <legend>Price, length and group</legend>
        <div className="form-row">
          <div>
            <label htmlFor="price">Price per person (BDT)</label>
            <input
              {...bind("price")}
              required
              type="number"
              min="1"
              step="0.01"
              inputMode="decimal"
            />
            <FieldError issues={issues} field="price" />
          </div>
          <div>
            <label htmlFor="maxGuests">Most guests at one time</label>
            <input {...bind("maxGuests")} required type="number" min={1} max={100} step={1} />
            <FieldError issues={issues} field="maxGuests" />
          </div>
        </div>
        <div className="form-row">
          <div>
            <label htmlFor="durationMinutes">Length</label>
            <select {...bind("durationMinutes")}>
              {durations.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatMinutes(minutes)}
                </option>
              ))}
            </select>
            <FieldError issues={issues} field="durationMinutes" />
          </div>
          <div>
            <label htmlFor="cutoffMinutes">Bookings close</label>
            <select {...bind("cutoffMinutes")}>
              {CUTOFF_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <FieldError issues={issues} field="cutoffMinutes" />
          </div>
        </div>
      </fieldset>

      <fieldset className="panel">
        <legend>Plan</legend>
        <p className="hint">
          List what happens, in order. Planned so far:{" "}
          {planned ? formatMinutes(planned) : "nothing"} of{" "}
          {formatMinutes(Number(state.durationMinutes))}.
        </p>
        <FieldError issues={issues} field="itinerary" />
        {state.itinerary.map((step, index) => (
          <div className="step-row" key={step.key}>
            <div>
              <label htmlFor={`step-title-${step.key}`}>Step {index + 1}</label>
              <input
                id={`step-title-${step.key}`}
                required
                minLength={2}
                maxLength={100}
                value={step.title}
                onChange={(event) => updateStep(step.key, { title: event.target.value })}
                placeholder="e.g. Tea and introductions"
              />
              <FieldError issues={issues} field={`itinerary[${index}].title`} />
            </div>
            <div>
              <label htmlFor={`step-minutes-${step.key}`}>Minutes</label>
              <input
                id={`step-minutes-${step.key}`}
                required
                type="number"
                min={5}
                max={720}
                step={1}
                value={step.minutes}
                onChange={(event) => updateStep(step.key, { minutes: event.target.value })}
              />
              <FieldError issues={issues} field={`itinerary[${index}].minutes`} />
            </div>
            <div className="step-wide">
              <label htmlFor={`step-text-${step.key}`}>Details (optional)</label>
              <textarea
                id={`step-text-${step.key}`}
                maxLength={500}
                rows={2}
                value={step.text}
                onChange={(event) => updateStep(step.key, { text: event.target.value })}
              />
              <FieldError issues={issues} field={`itinerary[${index}].text`} />
            </div>
            {state.itinerary.length > 1 && (
              <button
                type="button"
                className="link-button step-wide"
                onClick={() =>
                  update(
                    "itinerary",
                    state.itinerary.filter((item) => item.key !== step.key),
                  )
                }
              >
                Remove step {index + 1}
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="button secondary small"
          disabled={state.itinerary.length >= MAX_STEPS}
          onClick={() => {
            const key = nextKey.current++;
            update("itinerary", [...state.itinerary, { key, title: "", minutes: "", text: "" }]);
          }}
        >
          + Add step
        </button>
      </fieldset>

      <fieldset className="panel">
        <legend>What guests should know</legend>
        <p className="hint">Write one item per line.</p>
        {LIST_FIELDS.map((field) => (
          <div key={field}>
            <label htmlFor={field}>{LIST_COPY[field][0]}</label>
            <textarea
              {...bind(field)}
              rows={3}
              required={field === "languages"}
              placeholder={LIST_COPY[field][1]}
            />
            <FieldError issues={issues} field={field} />
          </div>
        ))}
      </fieldset>

      <fieldset className="panel">
        <legend>Where you meet</legend>
        <p className="hint">
          Guests see only the area and a rough spot on the map. The address and directions are
          shared once a booking is confirmed.
        </p>
        <div className="form-row">
          <div>
            <label htmlFor="area">Area</label>
            <input
              {...bind("area")}
              required
              minLength={2}
              maxLength={100}
              placeholder="e.g. Old Dhaka"
            />
            <FieldError issues={issues} field="area" />
          </div>
          <div>
            <label htmlFor="city">City</label>
            <input {...bind("city")} required minLength={2} maxLength={100} />
            <FieldError issues={issues} field="city" />
          </div>
        </div>
        <label htmlFor="address">Address</label>
        <input {...bind("address")} required minLength={5} maxLength={500} />
        <FieldError issues={issues} field="address" />
        <label htmlFor="meetingPoint">How to find you</label>
        <textarea
          {...bind("meetingPoint")}
          required
          minLength={5}
          maxLength={1000}
          rows={2}
          placeholder="e.g. Blue gate beside the tea stall"
        />
        <FieldError issues={issues} field="meetingPoint" />
        <p className="hint" role="status">
          {state.latitude && state.longitude
            ? `Map location set (${state.latitude}, ${state.longitude}).`
            : "No map location yet. Guests find experiences on the map, so this is required."}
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

      {formError && (
        <div className="form-banner error" role="alert">
          {formError}
        </div>
      )}
      <div className="form-actions">
        <button
          className="button secondary"
          type="submit"
          value={listing ? "save" : "draft"}
          disabled={busy}
        >
          {submitting === "save" || submitting === "draft"
            ? "Saving…"
            : listing
              ? "Save changes"
              : "Save as draft"}
        </button>
        {(!listing || listing.status === "DRAFT" || listing.status === "REJECTED") && (
          <button className="button" type="submit" value="review" disabled={busy}>
            {submitting === "review" ? "Submitting…" : "Submit for review"}
          </button>
        )}
      </div>
    </form>
  );
}
