/** Single source of truth for insight categories and OSM tags. Tag strings live only in this file. */
export type InsightCategoryId =
  | "food"
  | "groceries"
  | "health"
  | "education"
  | "worship"
  | "transport"
  | "finance"
  | "recreation";

type Tags = Record<string, string>;
type Label = { en: string; bn: string | null };

export type InsightCategoryConfig = {
  id: InsightCategoryId;
  label: { en: string; bn: string };
  active: boolean;
  order: number;
  filters: ReadonlyArray<{ key: string; values: readonly string[] }>;
  subtypeLabel(tags: Tags): Label;
  maxPerListing: number;
};

const titleCase = (value: string) => value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Label from the value of the first matching filter tag. */
function valueSubtype(filters: InsightCategoryConfig["filters"]) {
  return (tags: Tags): Label => {
    const value = subtypeValue(filters, tags);
    return { en: value ? titleCase(value) : "Place", bn: null };
  };
}

function subtypeValue(filters: InsightCategoryConfig["filters"], tags: Tags): string | null {
  for (const filter of filters) {
    const value = tags[filter.key];
    if (value && filter.values.includes(value)) return value;
  }
  return null;
}

function def(
  id: InsightCategoryId,
  order: number,
  label: { en: string; bn: string },
  filters: InsightCategoryConfig["filters"],
  options: { active?: boolean; subtypeLabel?: (tags: Tags) => Label } = {},
): InsightCategoryConfig {
  return {
    id,
    label,
    active: options.active ?? true,
    order,
    filters,
    subtypeLabel: options.subtypeLabel ?? valueSubtype(filters),
    maxPerListing: 15,
  };
}

const WORSHIP_LABELS: Record<string, string> = {
  muslim: "Mosque",
  christian: "Church",
  hindu: "Temple",
  buddhist: "Buddhist temple",
};

export const CATEGORIES: readonly InsightCategoryConfig[] = [
  def("food", 1, { en: "Food", bn: "খাবার" }, [
    { key: "amenity", values: ["restaurant", "cafe", "fast_food", "food_court"] },
    { key: "shop", values: ["bakery", "confectionery"] },
  ]),
  def("groceries", 2, { en: "Groceries & markets", bn: "মুদি ও বাজার" }, [
    {
      key: "shop",
      values: ["supermarket", "convenience", "greengrocer", "grocery", "mall", "department_store"],
    },
    { key: "amenity", values: ["marketplace"] },
  ]),
  def("health", 3, { en: "Pharmacy & hospitals", bn: "ফার্মেসি ও হাসপাতাল" }, [
    { key: "amenity", values: ["hospital", "clinic", "pharmacy", "doctors", "dentist"] },
    { key: "shop", values: ["chemist"] },
  ]),
  def(
    "education",
    4,
    { en: "Schools", bn: "স্কুল ও শিক্ষা" },
    [{ key: "amenity", values: ["school", "college", "university", "kindergarten"] }],
    {},
  ),
  def(
    "worship",
    5,
    { en: "Worship places", bn: "ইবাদতালয়" },
    [{ key: "amenity", values: ["place_of_worship"] }],
    {
      subtypeLabel: (tags) => ({
        en: WORSHIP_LABELS[tags.religion ?? ""] ?? "Place of worship",
        bn: tags.religion === "muslim" ? "মসজিদ" : null,
      }),
    },
  ),
  def("transport", 6, { en: "Transport", bn: "যাতায়াত" }, [
    { key: "highway", values: ["bus_stop"] },
    { key: "amenity", values: ["bus_station", "ferry_terminal"] },
    { key: "railway", values: ["station", "halt"] },
    { key: "station", values: ["subway"] },
  ]),
  def("finance", 7, { en: "Banks & ATMs", bn: "ব্যাংক ও এটিএম" }, [
    { key: "amenity", values: ["bank", "atm"] },
  ]),
  // Disabled by default; switch on to bring back the previous map "recreation" layer.
  def(
    "recreation",
    8,
    { en: "Parks & recreation", bn: "পার্ক ও বিনোদন" },
    [{ key: "leisure", values: ["park", "playground", "fitness_centre"] }],
    { active: false },
  ),
];

// Validate at module load: only safe tokens may ever reach an Overpass query.
for (const category of CATEGORIES) {
  for (const filter of category.filters) {
    if (!/^[a-z_]+$/.test(filter.key)) throw new Error(`Unsafe OSM key in category ${category.id}`);
    for (const value of filter.values)
      if (!/^[a-z_]+$/.test(value)) throw new Error(`Unsafe OSM value in category ${category.id}`);
  }
}

export function activeCategories(): InsightCategoryConfig[] {
  return CATEGORIES.filter((category) => category.active).sort((a, b) => a.order - b.order);
}

/** Old map ids accepted for one release. Remove once every client sends new ids. */
const ALIASES: Record<string, InsightCategoryId> = { healthcare: "health", shopping: "groceries" };

/** Maps request ids (new or alias) to active categories in display order. Unknown ids are reported. */
export function resolveCategories(rawIds: string[]): {
  categories: InsightCategoryConfig[];
  invalid: string[];
} {
  const active = activeCategories();
  const wanted = new Set<InsightCategoryId>();
  const invalid: string[] = [];
  for (const raw of rawIds) {
    const id = ALIASES[raw] ?? raw;
    const known = CATEGORIES.find((category) => category.id === id);
    if (!known) invalid.push(raw);
    else if (known.active) wanted.add(known.id); // an inactive category is silently ignored
  }
  return { categories: active.filter((category) => wanted.has(category.id)), invalid };
}

/** First matching category (by order) and its subtype, or null when no filter matches. */
export function classify(
  tags: Tags,
  categories: readonly InsightCategoryConfig[] = activeCategories(),
) {
  for (const category of categories) {
    for (const filter of category.filters) {
      const value = tags[filter.key];
      if (value && filter.values.includes(value))
        return { category, subtype: value, label: category.subtypeLabel(tags) };
    }
  }
  return null;
}

/** Overpass `nwr` filter lines for the given categories, built only from validated tokens. */
export function overpassFilterLines(
  categories: readonly InsightCategoryConfig[],
  area: string,
): string[] {
  const lines: string[] = [];
  for (const category of categories) {
    for (const filter of category.filters) {
      lines.push(`nwr["${filter.key}"~"^(${filter.values.join("|")})$"]${area};`);
    }
  }
  return lines;
}

export function categorySetHash(categories: readonly InsightCategoryConfig[]): string {
  return categories.map((category) => category.id).join(",");
}
