"use client";

import { useState } from "react";
import { type ListingMediaItem } from "@/features/listings/listings.types";
import "./media.css";

/** Public photo & video gallery for the listing detail page; opens on the cover image. */
export function ListingGallery({ media, title }: { media: ListingMediaItem[]; title: string }) {
  const items = [...media]
    .filter((item) => item.fileUrl)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const coverIndex = Math.max(
    0,
    items.findIndex((item) => item.isPrimary && item.mediaType === "IMAGE"),
  );
  const [selected, setSelected] = useState(coverIndex);
  const active = items[selected] ?? items[0];
  if (!active?.fileUrl) return null;

  return (
    <section className="listing-gallery" aria-label="Photos and videos">
      <div className="gallery-stage">
        {active.mediaType === "VIDEO" ? (
          <video key={active.id} src={active.fileUrl} controls playsInline preload="metadata" />
        ) : (
          <img src={active.fileUrl} alt={`${title} — photo ${selected + 1} of ${items.length}`} />
        )}
      </div>
      {items.length > 1 && (
        <div className="gallery-thumbs">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={index === selected ? "active" : ""}
              aria-label={`Show ${item.mediaType === "VIDEO" ? "video" : "photo"} ${index + 1}`}
              aria-pressed={index === selected}
              onClick={() => setSelected(index)}
            >
              {item.mediaType === "VIDEO" ? (
                <>
                  <video src={item.fileUrl ?? undefined} muted playsInline preload="metadata" />
                  <span className="play" aria-hidden>
                    ▶
                  </span>
                </>
              ) : (
                <img src={item.fileUrl ?? undefined} alt="" loading="lazy" />
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
