"use client";

import { useState } from "react";
import { getDictionary } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Painted } from "@/shared/ui/painted/painted";
import { SymbolIcon } from "@/shared/ui/icons/symbol-icon";
import { openAssistant } from "../chatbot/open-assistant";
import { type Listing } from "../listings/listings.types";
import { ExploreCard, ExploreTile } from "./explore-card";
import { isTrip, kindOf, mixKinds, type KindFilter, type Point } from "./explore-items";
import { factLine, placeLine, whenLine } from "./explore-labels";
import { ScrollRow } from "./scroll-row";

type SectionsProps = {
  /** Every place left after the filters. */
  listings: Listing[];
  kind: KindFilter;
  wide: boolean;
  /** A search or a day is chosen, so every match is listed instead of the first three. */
  searching: boolean;
  origin: Point | null;
  area: string | null;
  selectedId: string | null;
  travelLines: Map<string, string>;
  onKind: (kind: KindFilter) => void;
  /** Phone: pull the panel right up. */
  onSeeAll: () => void;
  /** Computer: the card under the pointer lights its pin. */
  onPoint: (id: string) => void;
};

const STARTERS = ["explore.ai.weekend", "explore.ai.flat", "explore.ai.holud"] as const;
const FIRST_ROW = 3;
/** The computer's "Near this week" row leads with experiences, so it keeps more before "See all". */
const FIRST_ROW_NEAR = 8;

function AssistantBand() {
  const { t } = useT();
  return (
    <Painted className="explore-ai">
      <div className="explore-ai-panel">
        <h2>
          <SymbolIcon name="assistant" size={26} />
          {t("explore.ai.title")}
        </h2>
        <div className="explore-ai-starters">
          {STARTERS.map((key) => (
            <button type="button" key={key} onClick={() => openAssistant(t(key))}>
              {t(key)}
            </button>
          ))}
        </div>
        <button type="button" className="explore-ai-type" onClick={() => openAssistant()}>
          {t("explore.ai.type")}
          <span>
            <SymbolIcon name="send" size={20} />
          </span>
        </button>
      </div>
    </Painted>
  );
}

/** Experiences and everything near first, then getaways, stays and venues, and homes to rent. */
export function ExploreSections({
  listings,
  kind,
  wide,
  searching,
  origin,
  area,
  selectedId,
  travelLines,
  onKind,
  onSeeAll,
  onPoint,
}: SectionsProps) {
  const { t, lang } = useT();
  const [city, setCity] = useState<string | null>(null);
  const other = getDictionary(lang === "en" ? "bn" : "en");

  const ofKind = (items: Listing[]) =>
    kind === "all" ? items : items.filter((listing) => kindOf(listing) === kind);
  const inTown = listings.filter((listing) => !isTrip(listing));
  const trips = listings.filter(isTrip);
  const cities = [...new Set(trips.map((listing) => listing.city))].sort();
  const chosenCity = city && cities.includes(city) ? city : null;
  const shownTrips = chosenCity ? trips.filter((listing) => listing.city === chosenCity) : trips;
  const stays = listings.filter((listing) => kindOf(listing) === "stay");
  const homes = listings.filter((listing) => kindOf(listing) === "rent");
  // A computer keeps experiences in the first row; the phone's "Near you" mixes all three.
  const near = wide
    ? ofKind(inTown).filter((listing) => kindOf(listing) === "experience")
    : mixKinds(ofKind(inTown));

  const card = (listing: Listing) => (
    <ExploreCard
      key={listing.id}
      listing={listing}
      line={travelLines.get(listing.id) ?? placeLine(listing, origin, t, lang)}
      selected={listing.id === selectedId}
    />
  );
  const tile = (listing: Listing, shape: "away" | "stay" | "home", line: string) => (
    <ExploreTile
      key={listing.id}
      listing={listing}
      shape={shape}
      line={line}
      selected={listing.id === selectedId}
    />
  );
  const facts = (listing: Listing) =>
    [listing.area ?? listing.city, factLine(listing, t, lang)].filter(Boolean);

  const pointAt = (event: React.MouseEvent) => {
    const card = (event.target as Element).closest('[id^="card-"]');
    if (card) onPoint(card.id.slice("card-".length));
  };

  const heading = (title: string, target: KindFilter, sub?: string, seeAll?: () => void) => (
    <div className="explore-heading">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {(seeAll || (kind === "all" && !searching)) && (
        <button type="button" onClick={seeAll ?? (() => onKind(target))}>
          {t("explore.seeAll")}
        </button>
      )}
    </div>
  );

  if (wide) {
    const row = (items: Listing[], first = FIRST_ROW) => (
      <div className="explore-grid">
        {(kind === "all" && !searching ? items.slice(0, first) : items).map(card)}
      </div>
    );
    const shows = (value: KindFilter) => kind === "all" || kind === value;
    return (
      <div className="explore-wide" onMouseOver={pointAt}>
        {near.length > 0 && (
          <section>
            {heading(t("explore.nearWeek"), "experience")}
            {row(near, FIRST_ROW_NEAR)}
          </section>
        )}
        {kind === "all" && <AssistantBand />}
        {shows("experience") && trips.length > 0 && (
          <section>
            {heading(t("explore.getaways"), "experience")}
            {row(trips)}
          </section>
        )}
        {shows("stay") && stays.length > 0 && (
          <section>
            {heading(t("explore.stays"), "stay")}
            {row(stays)}
          </section>
        )}
        {shows("rent") && homes.length > 0 && (
          <section>
            {heading(t("explore.homes"), "rent")}
            <p className="explore-note">{t("explore.homesNote")}</p>
            {row(homes)}
          </section>
        )}
      </div>
    );
  }

  const around = area ? t("explore.around", { place: area }) : null;
  const nearSub = lang === "en" ? [other["explore.nearLine"], around] : [around];

  return (
    <>
      {near.length > 0 && (
        <section>
          {heading(
            t("explore.near"),
            kind === "all" ? "experience" : kind,
            nearSub.filter(Boolean).join(" · "),
            onSeeAll,
          )}
          <ScrollRow className="explore-row">{near.map(card)}</ScrollRow>
        </section>
      )}
      <AssistantBand />
      {trips.length > 0 && (
        <section>
          {heading(
            t("explore.getaways"),
            "experience",
            lang === "en"
              ? `${other["explore.getawaysLine"]} ${t("explore.getawaysNote")}`
              : undefined,
          )}
          <div className="explore-places">
            {cities.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={chosenCity === name}
                onClick={() => setCity(chosenCity === name ? null : name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="explore-stack">
            {shownTrips.map((listing) =>
              tile(
                listing,
                "away",
                [listing.area ?? listing.city, whenLine(listing, lang)].filter(Boolean).join(", "),
              ),
            )}
          </div>
        </section>
      )}
      {stays.length > 0 && (
        <section>
          {heading(t("explore.stayVenues"), "stay")}
          <ScrollRow className="explore-row is-tiles">
            {stays.map((listing) => tile(listing, "stay", facts(listing).join(", ")))}
          </ScrollRow>
        </section>
      )}
      {homes.length > 0 && (
        <section>
          {heading(t("explore.homes"), "rent")}
          <p className="explore-note">{t("explore.homesNote")}</p>
          <div className="explore-homes">
            {homes.map((listing) => (
              <ExploreTile
                key={listing.id}
                listing={listing}
                shape="home"
                line={travelLines.get(listing.id) ?? facts(listing).join(" · ")}
                selected={listing.id === selectedId}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
