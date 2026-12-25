import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ModeRedirect } from "../features/landing/components/mode-redirect";
import { getListings } from "../features/listings/listings.api";
import { type Listing } from "../features/listings/listings.types";
import { IconBadge } from "../shared/ui/surfaces";
import type { IconName } from "../shared/ui/icons/icon-paths";
import { getT } from "../shared/i18n/server";
import { HOST_APPLY } from "../shared/mode";
import { HeroSearch } from "../features/landing/components/hero-search";
import { HeroSlideshow } from "../features/landing/components/hero-slideshow";
import { pickFeatured, toSlide } from "../features/landing/hero-slides";
import { LandingMap } from "../features/landing/components/landing-map";
import { ListingCard } from "../features/listings/components/listing-card";
import "../features/landing/landing.css";
import "../features/landing/hero.css";

/** Newest published places, mixed types (audit D3). Hidden when the API is unavailable. */
async function loadFeatured(): Promise<Listing[]> {
  const [longTerm, shortTerm] = await Promise.allSettled([
    getListings("?type=LONG_TERM&limit=6"),
    getListings("?type=SHORT_TERM&limit=6"),
  ]);
  const items = [longTerm, shortTerm].flatMap((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  // Interleave so the slideshow alternates homes and short-term places.
  const [first, second] = [
    items.filter((l) => l.listingType === "LONG_TERM"),
    items.filter((l) => l.listingType === "SHORT_TERM"),
  ];
  const mixed: Listing[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i += 1) {
    if (first[i]) mixed.push(first[i] as Listing);
    if (second[i]) mixed.push(second[i] as Listing);
  }
  return pickFeatured(mixed);
}

export default async function Home() {
  const { userId } = await auth();
  if (userId) return <ModeRedirect />;

  const { t } = await getT();
  const listings = await loadFeatured();
  const slides = listings.map(toSlide);
  const provide = [1, 2, 3] as const;
  const provideIcons: IconName[] = ["stay", "spark", "compass"];
  const easierIcons: IconName[] = ["search", "shield", "calendar", "message"];
  const easier = [1, 2, 3, 4] as const;

  return (
    <main className="landing">
      <section className="hero2" aria-label={t("brand.tagline")}>
        <div className="hero-main">
          <div className="hero-stage">
            <HeroSlideshow slides={slides} />
            <div className="hero-copy">
              <div className="eyebrow">{t("brand.tagline")}</div>
              <h1>{t("hero.title")}</h1>
              <p>{t("hero.sub")}</p>
            </div>
          </div>
          <HeroSearch />
        </div>
        <aside className="landing-side" aria-label={t("landing.signin.title")}>
          <div className="landing-signin ui-card tone-sage hydro">
            <div className="landing-signin-text">
              <h2>{t("landing.signin.title")}</h2>
              <p>{t("landing.signin.sub")}</p>
            </div>
            <div className="landing-signin-actions">
              <Link className="button" href="/sign-in">
                {t("nav.signIn")}
              </Link>
              <Link className="button secondary" href="/sign-up">
                {t("nav.getStarted")}
              </Link>
            </div>
          </div>
          <div className="landing-map ui-card glass-frost hydro hydro-sheer hydro-br">
            <div className="landing-map-head">
              <strong>{t("landing.map.title")}</strong>
              <Link href="/listings?view=map">{t("landing.map.open")} →</Link>
            </div>
            <LandingMap />
          </div>
        </aside>
      </section>

      {listings.length > 0 && (
        <section className="landing-section" aria-labelledby="featured-title">
          <h2 id="featured-title">{t("hero.stats.title")}</h2>
          <div className="listing-grid landing-listings">
            {listings.slice(0, 4).map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      )}

      <section className="landing-section" aria-labelledby="provide-title">
        <h2 id="provide-title">{t("provide.title")}</h2>
        <div className="landing-cards">
          {provide.map((n) => (
            <article key={n} className="landing-card glass-clear hydro hydro-sheer">
              <IconBadge
                name={provideIcons[n - 1] ?? "home"}
                tone={n === 2 ? "sand" : "sage"}
                size={52}
              />
              <h3>{t(`provide.${n}.title`)}</h3>
              <p>{t(`provide.${n}.body`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section soft" aria-labelledby="easier-title">
        <h2 id="easier-title">{t("easier.title")}</h2>
        <ul className="landing-easier">
          {easier.map((n) => (
            <li key={n} className="easier-card">
              <IconBadge name={easierIcons[n - 1] ?? "check"} tone="soft" size={44} />
              <h3>{t(`easier.${n}.title`)}</h3>
              <p>{t(`easier.${n}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-host hydro" aria-labelledby="host-title">
        <div>
          <h2 id="host-title">{t("apply.title")}</h2>
          <p>{t("apply.intro")}</p>
        </div>
        <Link className="button sand" href={HOST_APPLY}>
          {t("cta.host")}
        </Link>
      </section>

      <section className="landing-about">
        <p>{t("about.p1")}</p>
        <Link className="button secondary" href="/about">
          {t("cta.learn")}
        </Link>
      </section>
    </main>
  );
}
