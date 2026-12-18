"use client";

import Link from "next/link";
import { useT } from "../../lib/i18n/provider";
import type { DictKey } from "../../lib/i18n";
import { HOST_APPLY, HOST_HOME } from "../../lib/mode";

const CONTACT = "mailto:kaziabid.one@gmail.com";

const GROUPS: Array<{ title: DictKey; links: Array<{ label: DictKey; href: string }> }> = [
  { title: "footer.group.explore", links: [
    { label: "footer.link.home", href: "/listings?type=LONG_TERM" },
    { label: "footer.link.stays", href: "/listings?type=SHORT_TERM" },
    { label: "footer.link.venues", href: "/listings?propertyType=VENUE" },
    // No Experiences listing type yet: short-term activities and venues stand in (spec 11 §13.3).
    { label: "footer.link.experiences", href: "/listings?type=SHORT_TERM" },
  ] },
  { title: "footer.group.host", links: [
    { label: "footer.link.becomeHost", href: HOST_APPLY },
    { label: "footer.link.hostMode", href: HOST_HOME },
    { label: "footer.link.listSpace", href: HOST_APPLY },
  ] },
  { title: "footer.group.about", links: [
    { label: "footer.link.about", href: "/about" },
    { label: "footer.link.how", href: "/about#how" },
  ] },
  { title: "footer.group.support", links: [
    { label: "footer.link.contact", href: CONTACT },
    { label: "footer.link.help", href: CONTACT },
  ] },
];

export function SiteFooter() {
  const { t } = useT();
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link className="brand" href="/" aria-label="Rent & Nest">rent<span>&</span>nest</Link>
          <p>{t("footer.description")}</p>
        </div>
        {GROUPS.map((group) => (
          <nav key={group.title} className="footer-group" aria-label={t(group.title)}>
            <h2>{t(group.title)}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.label}>{link.href.startsWith("mailto:") ? <a href={link.href}>{t(link.label)}</a> : <Link href={link.href}>{t(link.label)}</Link>}</li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <p className="footer-copy">{t("footer.copyright")}</p>
    </footer>
  );
}
