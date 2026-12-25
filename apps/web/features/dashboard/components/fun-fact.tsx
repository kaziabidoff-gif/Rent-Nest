"use client";

import { useState } from "react";
import { pickFact } from "../fun-facts";
import { useT } from "../../../shared/i18n/provider";
import { IconBadge } from "../../../shared/ui/surfaces";
import { useNearby } from "../../map/components/nearby-provider";

/** Optional "Fun fact" card for the customer and host dashboards. Static data, no network. */
export function FunFactCard() {
  const { t, lang } = useT();
  const { center } = useNearby();
  const [skip, setSkip] = useState(0);
  const [today] = useState(() => new Date());
  const fact = pickFact(center, today, skip);
  return (
    <aside
      className="tip-card tip-tile fun-fact glass-clear hydro hydro-sheer"
      aria-label={t("card.funfact")}
    >
      <IconBadge name="spark" tone="sand" size={36} />
      <div>
        <span className="stat-label">{t("card.funfact")}</span>
        <p lang={lang}>{lang === "bn" ? fact.bn : fact.en}</p>
        <button type="button" className="stat-retry" onClick={() => setSkip((value) => value + 1)}>
          {t("fact.another")}
        </button>
      </div>
    </aside>
  );
}
