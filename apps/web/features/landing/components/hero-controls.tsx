"use client";

import { useT } from "../../../shared/i18n/provider";
import { Icon } from "../../../shared/ui/icons/icon";

/** Previous / pause-play / next plus dots. The pause button is the page's one control for the moving content (WCAG 2.2.2). */
export function HeroControls({
  count,
  index,
  playing,
  onPrev,
  onNext,
  onToggle,
  onSelect,
}: {
  count: number;
  index: number;
  playing: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggle: () => void;
  onSelect: (index: number) => void;
}) {
  const { t } = useT();
  if (count < 2) return null;
  return (
    <div className="hero-controls glass" role="group" aria-label={t("hero.featured")}>
      <button type="button" className="hero-ctl" aria-label={t("hero.prev")} onClick={onPrev}>
        <Icon name="arrow" size={18} className="flip" />
      </button>
      <button
        type="button"
        className="hero-ctl"
        aria-label={playing ? t("hero.pause") : t("hero.play")}
        aria-pressed={!playing}
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
          {playing ? (
            <path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" />
          ) : (
            <path d="M8 5.500v13l11-6.500z" />
          )}
        </svg>
      </button>
      <button type="button" className="hero-ctl" aria-label={t("hero.next")} onClick={onNext}>
        <Icon name="arrow" size={18} />
      </button>
      <ol className="hero-dots">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>
            <button
              type="button"
              className={`hero-dot${i === index ? " is-active" : ""}${i === index && playing ? " is-running" : ""}`}
              aria-label={t("hero.slideOf", { n: i + 1, total: count })}
              aria-current={i === index ? "true" : undefined}
              onClick={() => onSelect(i)}
            >
              <span />
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
