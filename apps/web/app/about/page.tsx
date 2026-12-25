import type { Metadata } from "next";
import Link from "next/link";
import { HOST_APPLY } from "../../shared/mode";
import { getT } from "../../shared/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: `${t("about.title")} · Rent & Nest` };
}

export default async function AboutPage() {
  const { t } = await getT();
  return (
    <main>
      <article className="about">
        <div className="eyebrow">Rent &amp; Nest</div>
        <h1>{t("about.title")}</h1>
        <p>{t("about.p1")}</p>
        <p>{t("about.p2")}</p>
        <p>{t("about.p3")}</p>
        <div className="about-cta">
          <Link className="button" href="/listings">
            {t("cta.stay")}
          </Link>
          <Link className="button secondary" href={HOST_APPLY}>
            {t("cta.host")}
          </Link>
        </div>
      </article>
      <section className="about-how" id="how" aria-labelledby="how-title">
        <h2 id="how-title">{t("about.how")}</h2>
        <p>{t("easier.title")}</p>
        <ul className="how-grid">
          {([1, 2, 3, 4] as const).map((n) => (
            <li key={n}>
              <h3>{t(`easier.${n}.title`)}</h3>
              <p>{t(`easier.${n}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
