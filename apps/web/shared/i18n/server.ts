import { cookies } from "next/headers";
import { LANG_COOKIE, getDictionary, parseLang, translate, type DictKey, type Lang } from "./index";

/** Current language from the `rn_lang` cookie (server components). */
export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** Translator for server components: `const { t } = await getT()`. */
export async function getT() {
  const lang = await getLang();
  const dict = getDictionary(lang);
  return {
    lang,
    t: (key: DictKey, values?: Record<string, string | number>) => translate(dict, key, values),
  };
}
