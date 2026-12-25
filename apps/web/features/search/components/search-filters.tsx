import Link from "next/link";
import type { Amenity, ShortTermCategory } from "../../listings/listings.types";
import { CATEGORY_LABELS } from "../../listings/listing-format";
import {
  SORT_LABELS,
  TRAVEL_MODES,
  activeDrawerFilterCount,
  type NormalizedSearch,
} from "../listing-search";

const CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[ShortTermCategory, string]>;

export function SearchFilters({
  search,
  amenities,
}: {
  search: NormalizedSearch;
  amenities: Amenity[];
}) {
  const { single, multi } = search;
  const drawerCount = activeDrawerFilterCount(search);

  return (
    <form
      className="search-filters"
      action="/listings"
      method="get"
      role="search"
      aria-label="Search listings"
    >
      <div className="search-bar">
        <label className="visually-hidden" htmlFor="filter-q">
          Keyword
        </label>
        <input
          id="filter-q"
          name="q"
          defaultValue={single.q}
          placeholder="Search by title, neighbourhood or city"
          maxLength={100}
        />
        <label className="visually-hidden" htmlFor="filter-city">
          City
        </label>
        <input
          id="filter-city"
          name="city"
          defaultValue={single.city}
          placeholder="City"
          maxLength={100}
        />
        <label className="visually-hidden" htmlFor="filter-type">
          Listing type
        </label>
        <select id="filter-type" name="type" defaultValue={single.type ?? ""}>
          <option value="">All spaces</option>
          <option value="LONG_TERM">Long-term homes</option>
          <option value="SHORT_TERM">Short-term stays &amp; venues</option>
          <option value="EXPERIENCE">Experiences</option>
        </select>
        <label className="visually-hidden" htmlFor="filter-sort">
          Sort by
        </label>
        <select id="filter-sort" name="sort" defaultValue={single.sort ?? "newest"}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <label className="visually-hidden" htmlFor="filter-commute">
          Commute to
        </label>
        <input
          id="filter-commute"
          className="commute-input"
          name="commute"
          defaultValue={search.commute?.to}
          placeholder="Commute to: work or school address (homes for rent)"
          maxLength={300}
        />
        <label className="visually-hidden" htmlFor="filter-by">
          Travel by
        </label>
        <select id="filter-by" name="by" defaultValue={search.commute?.by ?? "DRIVE"}>
          {Object.entries(TRAVEL_MODES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button className="button" type="submit">
          Search
        </button>
      </div>
      {search.view === "map" && <input type="hidden" name="view" value="map" />}

      <details className="filter-drawer" open={drawerCount > 0}>
        <summary>
          More filters{drawerCount > 0 && <span className="filter-badge">{drawerCount}</span>}
        </summary>
        <div className="filter-grid">
          <fieldset>
            <legend>
              Category <span className="muted">(short-term)</span>
            </legend>
            <div className="check-list">
              {CATEGORIES.map(([value, label]) => (
                <label key={value}>
                  <input
                    type="checkbox"
                    name="category"
                    value={value}
                    defaultChecked={multi.category.includes(value)}
                  />{" "}
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Price (BDT)</legend>
            <div className="range-row">
              <label>
                Min
                <input
                  type="number"
                  name="minPrice"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  defaultValue={single.minPrice}
                />
              </label>
              <label>
                Max
                <input
                  type="number"
                  name="maxPrice"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  defaultValue={single.maxPrice}
                />
              </label>
            </div>
            <p className="filter-hint muted">
              Homes are priced per month; stays and venues per hour, session or day. Choose a
              listing type for a meaningful range.
            </p>
            <label>
              Area or neighbourhood
              <input
                name="area"
                defaultValue={single.area}
                maxLength={100}
                placeholder="e.g. Gulshan"
              />
            </label>
          </fieldset>

          <fieldset>
            <legend>Size</legend>
            <label>
              Guests (at least)
              <input
                type="number"
                name="minCapacity"
                min="1"
                step="1"
                inputMode="numeric"
                defaultValue={single.minCapacity}
              />
            </label>
            <p className="filter-hint muted">Applies to stays and venues.</p>
            <label>
              Bedrooms (at least)
              <input
                type="number"
                name="bedrooms"
                min="0"
                step="1"
                inputMode="numeric"
                defaultValue={single.bedrooms}
              />
            </label>
            <p className="filter-hint muted">Applies to long-term homes.</p>
          </fieldset>

          {amenities.length > 0 && (
            <fieldset className="facility-fieldset">
              <legend>
                Facilities <span className="muted">(must have all)</span>
              </legend>
              <div className="check-list">
                {amenities.map((amenity) => (
                  <label key={amenity.id}>
                    <input
                      type="checkbox"
                      name="amenities"
                      value={amenity.id}
                      defaultChecked={multi.amenities.includes(amenity.id)}
                    />{" "}
                    {amenity.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
        {single.propertyType && (
          <input type="hidden" name="propertyType" value={single.propertyType} />
        )}
        <div className="filter-actions">
          <button className="button" type="submit">
            Apply filters
          </button>
          <Link
            className="button secondary"
            href={search.view === "map" ? "/listings?view=map" : "/listings"}
          >
            Clear all
          </Link>
        </div>
      </details>
    </form>
  );
}
