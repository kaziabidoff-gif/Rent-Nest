"use client";

import Link from "next/link";
import { formatNumber } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";
import { Icon } from "@/shared/ui/icons/icon";
import { MESSAGE_STRINGS } from "../messages.strings";

export function InboxButton({ host, unread }: { host: boolean; unread: number }) {
  const { lang } = useT();
  const label = MESSAGE_STRINGS[lang].inboxButton;
  return (
    <Link
      className={`nav-bell nav-inbox${host ? " is-host" : ""}`}
      href={host ? "/host/inbox" : "/dashboard/inbox"}
      aria-label={unread ? `${label} (${unread})` : label}
      title={label}
    >
      <Icon name="inbox" size={20} />
      {unread > 0 && (
        <span className="nav-badge" aria-hidden="true">
          {formatNumber(lang, Math.min(unread, 99))}
        </span>
      )}
    </Link>
  );
}
