import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { CUSTOMER_HOME, HOST_APPLY } from "@/shared/mode";
import { SignOutAction } from "./sign-out-button";
import type { useAppUser } from "./use-app-user";

type AppUser = ReturnType<typeof useAppUser>;

/** The signed-in person's picture, and the menu it opens. */
export function AccountMenu({
  user,
  displayName,
  hostStatus,
  open,
  onToggle,
}: {
  user: AppUser["user"];
  displayName: string;
  hostStatus: string;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();

  return (
    <div className="avatar-menu">
      <button
        type="button"
        className="avatar-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("account.menu")}
        onClick={onToggle}
      >
        {user?.imageUrl ? (
          <img src={user.imageUrl} alt="" width={36} height={36} />
        ) : (
          <span aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
        )}
      </button>
      {open && (
        <div className="avatar-popover" role="menu">
          <p className="avatar-name">{displayName}</p>
          <Link role="menuitem" href={CUSTOMER_HOME}>
            {t("account.dashboard")}
          </Link>
          <Link role="menuitem" href="/profile">
            {t("account.account")}
          </Link>
          {hostStatus !== "NONE" && (
            <Link role="menuitem" href={hostStatus === "VERIFIED" ? "/host/profile" : HOST_APPLY}>
              {t("account.hostStatus")}
            </Link>
          )}
          <SignOutAction role="menuitem">{t("account.signOut")}</SignOutAction>
        </div>
      )}
    </div>
  );
}
