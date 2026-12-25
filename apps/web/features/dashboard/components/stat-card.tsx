"use client";

import { useT } from "../../../shared/i18n/provider";
import type { IconName } from "../../../shared/ui/icons/icon";
import { StatTile } from "../../../shared/ui/surfaces";
import type { Tone } from "../../../shared/ui/surfaces";
import type { CardState } from "./use-card-value";

export type { CardState } from "./use-card-value";
export { useCardValue } from "./use-card-value";

/** Dashboard overview tile: translates the card state into the shared StatTile. */
export function StatCard({
  label,
  icon,
  tone,
  value,
  href,
  state,
  onRetry,
}: {
  label: string;
  icon: IconName;
  tone?: Tone;
  value?: React.ReactNode;
  href?: string;
  state: CardState;
  onRetry?: () => void;
}) {
  const { t } = useT();
  const kind = state === "ready" ? "value" : state;
  return (
    <StatTile
      icon={icon}
      tone={tone}
      label={label}
      value={value}
      href={href}
      kind={kind}
      soonLabel={t("card.soon")}
      errorLabel={t("state.error")}
      retryLabel={t("state.retry")}
      onRetry={onRetry}
    />
  );
}
