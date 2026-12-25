"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useT } from "../../../shared/i18n/provider";
import { HeroCaption } from "./hero-caption";
import { HeroControls } from "./hero-controls";
import { HeroSlideBackdrop } from "./hero-slide";
import type { HeroSlideData } from "./hero-types";

const INTERVAL_MS = 7000;
const SWIPE_PX = 48;

/**
 * Featured-places slideshow (background + caption + controls). Follows the carousel guidance researched in
 * spec 12 §19: slow auto-advance; pauses on hover and keyboard focus; stops for good after any manual
 * control; starts paused when the user prefers reduced motion; real buttons, dots, swipe and arrow keys;
 * only one slide is exposed to assistive tech at a time. It never holds the only route to a listing:
 * the same places are linked again in the grid below.
 */
export function HeroSlideshow({ slides }: { slides: HeroSlideData[] }) {
  const { t } = useT();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const startX = useRef<number | null>(null);
  const count = slides.length;

  // Autoplay is opt-out for most users and off for reduced-motion users; decided after mount (needs matchMedia).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlaying(count > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [count]);

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (!playing || held || count < 2) return;
    const timer = setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [playing, held, index, count, go]);

  const manual = (next: number) => {
    setPlaying(false);
    go(next);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      manual(index + 1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      manual(index - 1);
    }
  };
  const onDown = (event: PointerEvent) => {
    startX.current = event.clientX;
  };
  const onUp = (event: PointerEvent) => {
    if (startX.current === null) return;
    const delta = event.clientX - startX.current;
    startX.current = null;
    if (Math.abs(delta) > SWIPE_PX) manual(index + (delta < 0 ? 1 : -1));
  };

  const slide = slides[index];
  if (!slide)
    return (
      <div className="hero-show">
        <div className="hero-slides">
          <HeroSlideBackdrop
            slide={{
              id: "brand",
              title: "",
              place: "",
              price: "",
              kind: "",
              facts: [],
              imageUrl: null,
              href: "/",
              icon: "home",
            }}
            active
            priority={false}
          />
        </div>
      </div>
    );
  return (
    <div
      className="hero-show"
      role="group"
      aria-roledescription="carousel"
      aria-label={t("hero.featured")}
      onKeyDown={onKey}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={() => {
        startX.current = null;
      }}
    >
      <div className="hero-slides" aria-live={playing ? "off" : "polite"}>
        {slides.map((item, i) => (
          <HeroSlideBackdrop key={item.id} slide={item} active={i === index} priority={i === 0} />
        ))}
      </div>
      <div className="hero-dock">
        <HeroCaption slide={slide} />
        <HeroControls
          count={count}
          index={index}
          playing={playing && !held}
          onPrev={() => manual(index - 1)}
          onNext={() => manual(index + 1)}
          onToggle={() => setPlaying((value) => !value)}
          onSelect={manual}
        />
      </div>
    </div>
  );
}
