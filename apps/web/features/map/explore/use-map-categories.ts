import { useEffect, useState } from "react";
import {
  getNeighbourhoodCategories,
  type CategoryInfo,
} from "@/features/neighbourhood/neighbourhood.api";
import { FALLBACK_CATEGORIES } from "./facilities/category-icons";

/** The kinds of nearby place that can be shown, and which of them are switched on. */
export function useMapCategories() {
  const [categories, setCategories] = useState<CategoryInfo[]>(FALLBACK_CATEGORIES);
  const [enabled, setEnabled] = useState<Set<string>>(
    () => new Set(FALLBACK_CATEGORIES.map((category) => category.id)),
  );

  // The category list comes from the API so new categories need no web release; the static list covers first paint.
  useEffect(() => {
    const controller = new AbortController();
    getNeighbourhoodCategories(controller.signal)
      .then((list) => {
        setCategories(list);
        setEnabled(
          (current) =>
            new Set(
              list
                .filter(
                  (category) =>
                    category.defaultEnabled &&
                    (current.has(category.id) ||
                      !FALLBACK_CATEGORIES.some((f) => f.id === category.id)),
                )
                .map((category) => category.id),
            ),
        );
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  function toggleCategory(id: string) {
    setEnabled((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function setAll(on: boolean) {
    setEnabled(on ? new Set(categories.map((category) => category.id)) : new Set());
  }

  return { categories, enabled, toggleCategory, setAll };
}
