"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE } from "@/shared/i18n";
import { useT } from "@/shared/i18n/provider";

/** Shows the other language ("বাংলা" / "English"). Sets a one-year cookie and refreshes server content. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { lang, t } = useT();
  const router = useRouter();

  function switchLanguage() {
    const next = lang === "bn" ? "en" : "bn";
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <button
      type="button"
      className={`lang-switch ${className}`.trim()}
      onClick={switchLanguage}
      lang={lang === "bn" ? "en" : "bn"}
      aria-label={t("lang.switchLabel")}
    >
      {t("lang.switch")}
    </button>
  );
}
