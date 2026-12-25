"use client";

import { FormEvent, useState } from "react";
import { AdminState, AdminPanel, Empty } from "./admin-operations-parts";
import { useAdminData } from "./use-admin-operations-data";

type TaxonomyData = {
  propertyTypes: string[];
  amenities: Array<{ id: string; name: string; listingCount: number }>;
  locations: Array<{ city: string; listingCount: number }>;
};
export function AdminTaxonomy() {
  const state = useAdminData<TaxonomyData>("/taxonomy");
  const [name, setName] = useState("");
  async function add(event: FormEvent) {
    event.preventDefault();
    try {
      await state.request("/amenities", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      state.reload();
    } catch (error) {
      state.setError(error instanceof Error ? error.message : "Could not add amenity.");
    }
  }
  async function remove(id: string) {
    try {
      await state.request(`/amenities/${id}`, { method: "DELETE" });
      state.reload();
    } catch (error) {
      state.setError(error instanceof Error ? error.message : "Could not remove amenity.");
    }
  }
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {state.data && (
        <div className="aops-grid">
          <AdminPanel title="Listing categories">
            <p className="aops-hint">
              These property categories are code-defined and shared with listing forms.
            </p>
            <ul className="aops-list">
              {state.data.propertyTypes.map((type) => (
                <li key={type}>{type.replaceAll("_", " ").toLowerCase()}</li>
              ))}
            </ul>
          </AdminPanel>
          <AdminPanel
            title="Amenities"
            action={
              <form className="aops-inline-form" onSubmit={(event) => void add(event)}>
                <label className="sr-only" htmlFor="new-amenity">
                  New amenity
                </label>
                <input
                  id="new-amenity"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder="Add an amenity"
                />
                <button className="button" type="submit">
                  Add
                </button>
              </form>
            }
          >
            {state.data.amenities.length ? (
              <ul className="aops-list">
                {state.data.amenities.map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.name}
                      <small>{item.listingCount} listings</small>
                    </span>
                    <button
                      className="button secondary"
                      type="button"
                      disabled={item.listingCount > 0}
                      title={
                        item.listingCount ? "Amenity is attached to listings" : "Delete amenity"
                      }
                      onClick={() => void remove(item.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No amenities have been configured.</Empty>
            )}
          </AdminPanel>
          <AdminPanel title="Listing locations">
            <p className="aops-hint">
              Locations are collected from listing records. Add or change them by editing a listing.
            </p>
            {state.data.locations.length ? (
              <ul className="aops-list">
                {state.data.locations.map((item) => (
                  <li key={item.city}>
                    {item.city}
                    <small>{item.listingCount} listings</small>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No listing locations yet.</Empty>
            )}
          </AdminPanel>
        </div>
      )}
    </AdminState>
  );
}
