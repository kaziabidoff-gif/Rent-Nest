"use client";

import { createContext, useContext, useMemo } from "react";
import { translate, type DictKey, type Dictionary, type Lang } from "./index";

type I18nValue = { lang: Lang; dict: Dictionary };
const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  lang,
  dict,
  children,
}: {
  lang: Lang;
  dict: Dictionary;
  children: React.ReactNode;
}) {
  const value = useMemo(() => ({ lang, dict }), [lang, dict]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Client hook: `const { t, lang } = useT()`. */
export function useT() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useT must be used inside I18nProvider.");
  const { lang, dict } = context;
  return {
    lang,
    t: (key: DictKey, values?: Record<string, string | number>) => translate(dict, key, values),
  };
}
