import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ModeRedirect } from "../features/landing/components/mode-redirect";
import { getListings, type Listing } from "../features/listings/api";
import { getT } from "../shared/i18n/server";
import { HOST_APPLY } from "../shared/mode";
import { LandingMap } from "../features/landing/components/landing-map";
import { ListingCard } from "../features/listings/components/listing-card";
import "../features/landing/landing.css";

/** Mixed listing types for the small row (audit D3). Hidden when the API is unavailable. */
async function loadMixed(): Promise<Listing[]> {
  const [longTerm, shortTerm] = await Promise.allSettled([getListings("?type=LONG_TERM&limit=2"), getListings("?type=SHORT_TERM&limit=2")]);
  const items = [longTerm, shortTerm].flatMap((result) => (result.status === "fulfilled" ? result.value.slice(0, 2) : []));
  return items.slice(0, 4);
}

export default async function Home() {
  const { userId } = await auth();
  if (userId) return <ModeRedirect />;

  const { t } = await getT();
  const listings = await loadMixed();
  const provide = [1, 2, 3] as const;
  const easier = [1, 2, 3, 4] as const;

  return (
    <main className="landing">
      <section className="landing-hero">
        <div>
          <div className="eyebrow">{t("brand.tagline")}</div>
          <h1>{t("hero.title")}</h1>
          <p>{t("hero.sub")}</p>
          <ul className="landing-chips" aria-label={t("brand.core")}>
            <li>{t("hero.chip.1")}</li><li>{t("hero.chip.2")}</li><li>{t("hero.chip.3")}</li>
          </ul>
          <div className="hero-actions">
            <Link className="button" href="/listings?type=SHORT_TERM">{t("cta.experiences")}</Link>
            <Link className="button secondary" href="/listings?type=LONG_TERM">{t("cta.stay")}</Link>
            <Link className="landing-link" href="/listings?propertyType=VENUE">{t("cta.venues")} →</Link>
          </div>
        </div>
        <aside className="landing-side" aria-label={t("landing.signin.title")}>
          <div className="landing-signin">
            <h2>{t("landing.signin.title")}</h2>
            <p>{t("landing.signin.sub")}</p>
            <div className="landing-signin-actions">
              <Link className="button" href="/sign-in">{t("nav.signIn")}</Link>
              <Link className="button secondary" href="/sign-up">{t("nav.getStarted")}</Link>
            </div>
          </div>
          <div className="landing-map">
            <div className="landing-map-head"><strong>{t("landing.map.title")}</strong><Link href="/map">{t("landing.map.open")} →</Link></div>
            <LandingMap />
          </div>
        </aside>
      </section>

      <section className="landing-section" aria-labelledby="provide-title">
        <h2 id="provide-title">{t("provide.title")}</h2>
        <div className="landing-cards">
          {provide.map((n) => (
            <article key={n} className="landing-card">
              <span className="landing-num" aria-hidden="true">{n}</span>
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
            <li key={n}><h3>{t(`easier.${n}.title`)}</h3><p>{t(`easier.${n}.body`)}</p></li>
          ))}
        </ul>
      </section>

      <section className="landing-host" aria-labelledby="host-title">
        <div>
          <h2 id="host-title">{t("apply.title")}</h2>
          <p>{t("apply.intro")}</p>
        </div>
        <Link className="button sand" href={HOST_APPLY}>{t("cta.host")}</Link>
      </section>

      {listings.length > 0 && (
        <section className="landing-section" aria-label={t("cta.experiences")}>
          <div className="listing-grid landing-listings">
            {listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        </section>
      )}

      <section className="landing-about">
        <p>{t("about.p1")}</p>
        <Link className="button secondary" href="/about">{t("cta.learn")}</Link>
      </section>
    </main>
  );
}
