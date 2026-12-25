import { Icon } from "../../../shared/ui/icons/icon";
import type { HeroSlideData } from "./hero-types";

/** One slide's background: the photo (or a painted fallback) with a slow Ken Burns drift while active. Purely visual. */
export function HeroSlideBackdrop({
  slide,
  active,
  priority,
}: {
  slide: HeroSlideData;
  active: boolean;
  priority: boolean;
}) {
  return (
    <div className={`hero-slide${active ? " is-active" : ""}`} aria-hidden={!active}>
      {slide.imageUrl ? (
        <img
          src={slide.imageUrl}
          alt=""
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
        />
      ) : (
        <div className="hero-slide-paint">
          <Icon name={slide.icon} size={160} />
        </div>
      )}
    </div>
  );
}
