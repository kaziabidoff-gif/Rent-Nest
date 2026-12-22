import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { SignedInHome } from "../features/landing/components/signed-in-home";
import { getListings, type Listing } from "../features/listings/api";
import { IconBadge } from "../shared/ui/surfaces";
import type { IconName } from "../shared/ui/icons/icon-paths";
import { getT } from "../shared/i18n/server";
import { HOST_APPLY } from "../shared/mode";
import { pickFeatured } from "../features/landing/hero-slides";
import { HomeMap } from "../features/map/home/home-map";
import { ListingCard } from "../features/listings/components/listing-card";
import "../features/landing/landing.css";

/** Newest published places, one kind after the other so the row is mixed. Hidden when the API is unavailable. */
async function loadFeatured(): Promise<Listing[]> {
  const results = await Promise.allSettled((["EXPERIENCE", "SHORT_TERM", "LONG_TERM"] as const).map((type) => getListings(`?type=${type}&limit=6`)));
  const kinds = results.map((result) => (result.status === "fulfilled" ? result.value : []));
  const longest = Math.max(...kinds.map((items) => items.length));
  return pickFeatured(Array.from({ length: longest }, (_, i) => kinds.flatMap((items) => items.slice(i, i + 1))).flat());
}

export default async function Home() {
  const { userId } = await auth();
  if (userId) return <SignedInHome />;

  const { t } = await getT();
  const listings = await loadFeatured();
  const provide = [1, 2, 3] as const;
  const provideIcons: IconName[] = ["stay", "spark", "compass"];
  const easierIcons: IconName[] = ["search", "shield", "calendar", "message"];
  const easier = [1, 2, 3, 4] as const;

  return (
    <main className="landing">
      <HomeMap />

      <section className="landing-signin landing-signin-row ui-card tone-sage hydro" aria-labelledby="signin-title">
        <div className="landing-signin-text"><h2 id="signin-title">{t("landing.signin.title")}</h2><p>{t("landing.signin.sub")}</p></div>
        <div className="landing-signin-actions">
          <Link className="button" href="/sign-in">{t("nav.signIn")}</Link>
          <Link className="button secondary" href="/sign-up">{t("nav.getStarted")}</Link>
        </div>
      </section>

      {listings.length > 0 && (
        <section className="landing-section" aria-labelledby="featured-title">
          <h2 id="featured-title">{t("hero.stats.title")}</h2>
          <div className="listing-grid landing-listings">
            {listings.slice(0, 4).map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        </section>
      )}

      <section className="landing-section" aria-labelledby="provide-title">
        <h2 id="provide-title">{t("provide.title")}</h2>
        <div className="landing-cards">
          {provide.map((n) => (
            <article key={n} className="landing-card glass-clear hydro hydro-sheer">
              <IconBadge name={provideIcons[n - 1] ?? "home"} tone={n === 2 ? "sand" : "sage"} size={52} />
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
            <li key={n} className="easier-card"><IconBadge name={easierIcons[n - 1] ?? "check"} tone="soft" size={44} /><h3>{t(`easier.${n}.title`)}</h3><p>{t(`easier.${n}.body`)}</p></li>
          ))}
        </ul>
      </section>

      <section className="landing-host hydro" aria-labelledby="host-title">
        <div>
          <h2 id="host-title">{t("apply.title")}</h2>
          <p>{t("apply.intro")}</p>
        </div>
        <Link className="button sand" href={HOST_APPLY}>{t("cta.host")}</Link>
      </section>

      <section className="landing-about">
        <p>{t("about.p1")}</p>
        <Link className="button secondary" href="/about">{t("cta.learn")}</Link>
      </section>
    </main>
  );
}
