"use client";

import { useT } from "../../../shared/i18n/provider";
import { ActionTile, SectionCard, type Tone } from "../../../shared/ui/surfaces";
import { CATEGORIES } from "../../listings/categories";

const TONES: Tone[] = ["sage", "soft", "sand", "soft", "sage", "forest"];

/** Category tiles: one painted tile per kind of place; unsupported ones are dashed and disabled. */
export function CategoryTiles() {
  const { t } = useT();
  return (
    <SectionCard
      id="explore-title"
      title={t("dash.explore.title")}
      icon="compass"
      tone="soft"
      className="cat-tiles glass-clear hydro hydro-sheer hydro-flip"
    >
      <div className="tile-grid">
        {CATEGORIES.map((category, index) => (
          <ActionTile
            key={category.label}
            icon={category.icon}
            label={category.label}
            tone={TONES[index % TONES.length]}
            href={category.query !== null ? `/listings${category.query}` : undefined}
            disabled={category.query === null}
            hint={category.query === null ? t("card.soon") : undefined}
          />
        ))}
      </div>
    </SectionCard>
  );
}
