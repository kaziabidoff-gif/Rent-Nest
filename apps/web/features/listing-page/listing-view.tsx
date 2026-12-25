"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { formatNumber, localeFor } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { IconButton } from "@/shared/ui/button/icon-button";
import { SymbolIcon, type SymbolName } from "@/shared/ui/icons/symbol-icon";
import { BookingPanel } from "../availability/components/booking-panel";
import { openAssistant } from "../chatbot/open-assistant";
import { SeatBooking } from "../experiences/components/seat-booking";
import { FavouriteButton } from "../favourites/components/favourite-button";
import { ReportListing } from "../listings/components/report-listing";
import { StreetAddress } from "../listings/components/street-address";
import { CATEGORY_LABELS, chargeSuffix } from "../listings/listing-format";
import type { ExperienceDetails, Listing, LongTermDetails } from "../listings/listings.types";
import { LongTermActions } from "../long-term/components/long-term-actions";
import { MessageHost } from "../messages/components/message-host";
import { ReviewsSection } from "../reviews/components/reviews-section";
import { ExtraChargeList } from "../venues/components/extra-charge-list";
import { BookingCard, type SheetTarget } from "./listing-booking";
import { ListingMap, ListingMedia } from "./listing-media";
import {
  advanceNote,
  headlineFacts,
  homeRows,
  lengthText,
  money,
  priceUnit,
  type HeadlineFact,
} from "./listing-page-text";
import { useNextTimes, type NextTime } from "./use-next-times";

const FACT_ICONS: Record<HeadlineFact["icon"], SymbolName> = {
  clock: "clock",
  group: "group",
  language: "language",
  bed: "bed",
  bath: "bath",
  area: "area",
};

export type ListingRating = { average: number; count: number } | null;

export function ListingView({
  listing,
  rating,
  neighbourhood,
}: {
  listing: Listing;
  rating: ListingRating;
  neighbourhood: ReactNode;
}) {
  const { t, lang } = useT();
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [picked, setPicked] = useState<NextTime | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const experience = listing.experienceDetails;
  const stay = listing.shortTermDetails;
  const home = listing.listingType === "LONG_TERM" ? listing.longTermDetails : null;
  const isHome = listing.listingType === "LONG_TERM";
  const nextTimes = useNextTimes(listing.id, Boolean(experience));
  const facts = headlineFacts(listing, t, lang);
  const price = money(listing.price, lang);
  const unit = priceUnit(listing, t);
  const area = [listing.area ?? listing.city, stay && CATEGORY_LABELS[stay.category]]
    .filter(Boolean)
    .join(" · ");
  const extras = listing.extraCharges
    .filter((charge) => !charge.isMandatory)
    .map((charge) => ({
      id: charge.id,
      name: charge.name,
      price: `${money(charge.amount, lang)} ${chargeSuffix(charge.chargeType)}`.trim(),
    }));
  const prompts = isHome
    ? (["page.ai.moveIn", "page.ai.visit"] as const)
    : (["page.ai.included", "page.ai.cancel", "page.ai.similar"] as const);
  const ask = (question?: string) => openAssistant(question && `${question} (${listing.title})`);
  const advance = home?.securityDeposit ?? null;
  const advanceBox = advance !== null && (
    <p className="listing-advance">
      <b>{t("page.advance", { amount: money(advance, lang) })}</b>
      <br />
      {advanceNote(advance, listing.price, t, lang)}
    </p>
  );
  const seatsLine = (time: NextTime) =>
    time.seatsLeft === undefined
      ? null
      : t(time.seatsLeft === 1 ? "exp.seatLeft" : "exp.seatsLeft", {
          n: formatNumber(lang, time.seatsLeft),
        });

  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/listings");
  }

  return (
    <main className="listing-page" data-kind={listing.listingType}>
      <div className="listing-top">
        <Link href="/listings">
          <SymbolIcon name="arrowBack" size={20} />
          {t("page.back")}
        </Link>
        <FavouriteButton listing={listing} variant="labelled" />
      </div>
      <header className="listing-head">
        <p className="listing-phone-price">
          <b>{price}</b> {unit}
        </p>
        <h1>{listing.title}</h1>
        <p className="listing-where">
          {rating && (
            <span className="listing-rating">
              <SymbolIcon name="star" size={16} />
              {formatNumber(lang, Math.round(rating.average * 10) / 10)}
            </span>
          )}
          <span>{area}</span>
          {listing.hostIdChecked && (
            <span className="listing-verified">✓ {t("page.verified")}</span>
          )}
        </p>
      </header>

      <div className="listing-hero">
        <ListingMedia listing={listing} />
        <div className="listing-hero-buttons">
          <IconButton label={t("page.back")} className="glass-strong" onClick={back}>
            <SymbolIcon name="arrowBack" />
          </IconButton>
          <FavouriteButton listing={listing} />
        </div>
      </div>

      <div className="listing-columns">
        <div className="listing-main">
          {facts.length > 0 && (
            <ul className="listing-facts">
              {facts.map((fact) => (
                <li key={fact.text}>
                  <SymbolIcon name={FACT_ICONS[fact.icon]} size={20} />
                  {fact.text}
                </li>
              ))}
            </ul>
          )}
          <div className="listing-phone-only">
            {home && <HomeGrid details={home} />}
            {advanceBox}
          </div>

          <button type="button" className="listing-ask-row" onClick={() => ask()}>
            <SymbolIcon name="assistant" />
            <span>{t(isHome ? "page.askHome" : "page.askThis")}</span>
            <SymbolIcon name="chevronRight" size={20} />
          </button>

          {nextTimes.length > 0 && (
            <section className="listing-section listing-phone-only">
              <h2>{t("page.nextTimes")}</h2>
              <div className="listing-next">
                {nextTimes.map((time) => (
                  <button
                    key={time.startAt}
                    type="button"
                    onClick={() => {
                      setPicked(time);
                      setSheet("book");
                    }}
                  >
                    <b>{dayName(time.startAt, localeFor(lang))}</b>
                    {clock(time.startAt, localeFor(lang))}
                    <small>{seatsLine(time)}</small>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="listing-section listing-about">
            <h2>
              {t(experience ? "page.aboutDo" : isHome ? "page.aboutHome" : "page.aboutPlace")}
            </h2>
            <p>{listing.description}</p>
          </section>

          <div className="listing-ask-box">
            <b>
              <SymbolIcon name="assistant" />
              {t("page.askThis")}
            </b>
            <div>
              {prompts.map((key) => (
                <button key={key} type="button" onClick={() => ask(t(key))}>
                  {t(key)}
                </button>
              ))}
            </div>
          </div>

          {home && (
            <section className="listing-section listing-wide-only">
              <h2>{t("page.aboutHome")}</h2>
              <HomeGrid details={home} />
            </section>
          )}

          {experience && <Itinerary details={experience} />}

          {listing.amenities.length > 0 && (
            <section className="listing-section">
              <h2>{t("page.offers")}</h2>
              <ul className="chip-list">
                {listing.amenities.map((amenity) => (
                  <li key={amenity.id}>{amenity.name}</li>
                ))}
              </ul>
            </section>
          )}

          {experience?.hostStory && (
            <section className="listing-section">
              <h2>{t("page.yourHost")}</h2>
              <p className="preserve-lines">{experience.hostStory}</p>
            </section>
          )}

          <section className="listing-section listing-reviews">
            <ReviewsSection
              listingId={listing.id}
              listingTitle={listing.title}
              listingType={listing.listingType}
            />
          </section>

          <section className="listing-section">
            <h2>{t(experience ? "page.whereMeet" : "page.whereIs")}</h2>
            <div className="listing-phone-only">
              <ListingMap listing={listing} />
            </div>
            <p>
              <b>{experience?.meetingPoint ?? area}</b>
            </p>
            {experience && !experience.meetingPoint && (
              <p className="listing-muted">{t("page.meetNote")}</p>
            )}
            {stay && <p className="listing-muted">{listing.address}</p>}
            {isHome && <StreetAddress listingId={listing.id} />}
          </section>

          {!isHome && (
            <section className="listing-section">
              <h2>{t("page.goodToKnow")}</h2>
              {experience && <ExperienceNotes details={experience} />}
              {stay && stay.rules.length > 0 && (
                <>
                  <h3>{t("page.rules")}</h3>
                  <ul className="rule-list">
                    {stay.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </>
              )}
              <h3>{t("page.cancel")}</h3>
              <p>
                {stay?.cancellationPolicy ??
                  t(stay && !stay.instantBooking ? "page.cancelRequest" : "page.cancelPaid")}
              </p>
            </section>
          )}

          <section className="listing-section">{neighbourhood}</section>
          <ReportListing listingId={listing.id} />
        </div>

        <aside className="listing-aside">
          <BookingCard target={sheet} onClose={closeSheet}>
            <p className="listing-price">
              <b>{price}</b> {unit}
            </p>
            {advanceBox}
            {stay && <ExtraChargeList charges={listing.extraCharges} />}
            {experience ? (
              <SeatBooking
                key={picked?.startAt ?? "none"}
                listing={{
                  id: listing.id,
                  maxGuests: experience.maxGuests,
                  optionalExtras: extras,
                }}
                initial={picked}
              />
            ) : stay ? (
              <BookingPanel
                listing={{
                  id: listing.id,
                  capacity: stay.capacity,
                  instantBooking: stay.instantBooking,
                  optionalExtras: extras,
                }}
              />
            ) : (
              <LongTermActions listingId={listing.id} />
            )}
            {!experience && <p className="listing-muted">{t("page.confirmedByHost")}</p>}
            <MessageHost listingId={listing.id} listingType={listing.listingType} />
          </BookingCard>
        </aside>
      </div>

      <button
        type="button"
        className="icon-button listing-ask-ai"
        aria-label={t("ask.ai")}
        onClick={() => ask()}
      >
        <SymbolIcon name="assistant" />
      </button>

      <div className="listing-bar glass-strong">
        {isHome ? (
          <>
            <button type="button" className="button secondary" onClick={() => setSheet("visit")}>
              {t("page.visit")}
            </button>
            <button type="button" className="button" onClick={() => setSheet("message")}>
              {t("page.contact")}
            </button>
          </>
        ) : (
          <>
            <span>
              <b>{price}</b> {unit}
              {nextTimes[0] && <small>{seatsLine(nextTimes[0])}</small>}
            </span>
            <button type="button" className="button" onClick={() => setSheet("book")}>
              {t(experience ? "page.chooseTime" : "page.chooseDates")}
            </button>
          </>
        )}
      </div>
    </main>
  );
}

function dayName(iso: string, locale: string): string {
  // British order puts the day first: "Sat 26 Dec".
  return new Intl.DateTimeFormat(locale === "en-BD" ? "en-GB" : locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Dhaka",
  })
    .format(new Date(iso))
    .replace(",", "");
}

function clock(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

function HomeGrid({ details }: { details: LongTermDetails }) {
  const { t, lang } = useT();
  return (
    <dl className="listing-home-grid">
      {homeRows(details, t, lang).map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Itinerary({ details }: { details: ExperienceDetails }) {
  const { t, lang } = useT();
  if (!details.itinerary.length) return null;
  return (
    <ol className="listing-steps">
      {details.itinerary.map((step, index) => (
        <li key={index}>
          <b>{step.title}</b>
          <small>{lengthText(step.minutes, t, lang)}</small>
          {step.text && <p>{step.text}</p>}
        </li>
      ))}
    </ol>
  );
}

function ExperienceNotes({ details }: { details: ExperienceDetails }) {
  const { t, lang } = useT();
  const lists = [
    [t("page.included"), details.included],
    [t("page.notIncluded"), details.notIncluded],
    [t("page.bring"), details.whatToBring],
    [t("page.pleaseNote"), details.restrictions],
  ] as const;
  return (
    <>
      {lists
        .filter(([, items]) => items.length > 0)
        .map(([title, items]) => (
          <div key={title}>
            <h3>{title}</h3>
            <ul className="rule-list">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      <p>{t("page.closes", { length: lengthText(details.cutoffMinutes, t, lang) })}</p>
    </>
  );
}
