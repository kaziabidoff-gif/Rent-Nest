/** Visual only: glyph per category id. Labels come from the API. Fallback list is for first paint. */
export const CATEGORY_GLYPHS: Record<string, string> = {
  food: "🍴",
  groceries: "🛒",
  health: "✚",
  education: "🎓",
  worship: "🕌",
  transport: "🚌",
  finance: "৳",
  recreation: "🌳",
};

export const FALLBACK_CATEGORIES = [
  { id: "food", label: "Food", labelBn: "খাবার", order: 1, defaultEnabled: true },
  {
    id: "groceries",
    label: "Groceries & markets",
    labelBn: "মুদি ও বাজার",
    order: 2,
    defaultEnabled: true,
  },
  {
    id: "health",
    label: "Pharmacy & hospitals",
    labelBn: "ফার্মেসি ও হাসপাতাল",
    order: 3,
    defaultEnabled: true,
  },
  { id: "education", label: "Schools", labelBn: "স্কুল ও শিক্ষা", order: 4, defaultEnabled: true },
  { id: "worship", label: "Worship places", labelBn: "ইবাদতালয়", order: 5, defaultEnabled: true },
  { id: "transport", label: "Transport", labelBn: "যাতায়াত", order: 6, defaultEnabled: true },
  {
    id: "finance",
    label: "Banks & ATMs",
    labelBn: "ব্যাংক ও এটিএম",
    order: 7,
    defaultEnabled: true,
  },
];

export const glyphFor = (id: string) => CATEGORY_GLYPHS[id] ?? "•";
