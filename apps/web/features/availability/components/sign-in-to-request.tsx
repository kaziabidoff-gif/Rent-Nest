import Link from "next/link";
import { useT } from "@/shared/i18n/provider";

export function SignInToRequest({ listingId }: { listingId: string }) {
  const { t } = useT();
  return (
    <Link className="button" href={`/sign-in?redirect_url=/listings/${listingId}`}>
      {t("avail.signInToRequest")}
    </Link>
  );
}
