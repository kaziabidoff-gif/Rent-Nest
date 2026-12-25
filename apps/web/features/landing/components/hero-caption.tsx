"use client";

import Link from "next/link";
import { useT } from "../../../shared/i18n/provider";
import { Icon } from "../../../shared/ui/icons/icon";
import type { HeroSlideData } from "./hero-types";

/** The glass card that describes the current slide: kind, title, place, key facts, price and a link. Keyed by slide so it re-animates on change. */
export function HeroCaption({ slide }: { slide: HeroSlideData }) {
  const { t } = useT();
  return (
    <article className="hero-caption glass glass--strong" key={slide.id}>
      <span className="hero-kind">
        <Icon name={slide.icon} size={14} />
        {slide.kind}
      </span>
      <h2 className="hero-caption-title">{slide.title}</h2>
      <p className="hero-caption-place">
        <Icon name="pin" size={15} />
        <span>{slide.place}</span>
      </p>
      {slide.facts.length > 0 && (
        <ul className="hero-facts">
          {slide.facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      )}
      <div className="hero-caption-foot">
        <strong className="hero-price">{slide.price}</strong>
        <Link className="button hero-view" href={slide.href}>
          {t("hero.view")}
          <Icon name="arrow" size={16} />
        </Link>
      </div>
    </article>
  );
}
