import { haversineMeters } from "../map/components/geo";

/** Short, static facts for the dashboards' optional "Fun fact" card (spec 11 §12). No database, no API. */
export type FunFact = { id: string; areaKeys: string[]; en: string; bn: string };

export const AREAS: Array<{ key: string; lat: number; lng: number }> = [
  { key: "dhaka", lat: 23.8103, lng: 90.4125 },
  { key: "coxsbazar", lat: 21.4272, lng: 92.0058 },
  { key: "sylhet", lat: 24.8949, lng: 91.8687 },
  { key: "khulna", lat: 22.8456, lng: 89.5403 },
];

export const AREA_RADIUS_M = 8000;

export const FACTS: FunFact[] = [
  {
    id: "dhaka-mosques",
    areaKeys: ["dhaka"],
    en: "Dhaka is often called the City of Mosques.",
    bn: "ঢাকাকে প্রায়ই মসজিদের শহর বলা হয়।",
  },
  {
    id: "dhaka-rickshaw",
    areaKeys: ["dhaka"],
    en: "Dhaka is known worldwide for its colourful rickshaws.",
    bn: "রঙিন রিকশার জন্য ঢাকা সারা বিশ্বে পরিচিত।",
  },
  {
    id: "coxsbazar-beach",
    areaKeys: ["coxsbazar"],
    en: "Cox's Bazar has one of the longest natural sea beaches in the world.",
    bn: "কক্সবাজারে রয়েছে বিশ্বের দীর্ঘতম প্রাকৃতিক সমুদ্রসৈকতগুলোর একটি।",
  },
  {
    id: "sylhet-tea",
    areaKeys: ["sylhet"],
    en: "Sylhet is famous for its rolling tea gardens.",
    bn: "চা-বাগানের জন্য সিলেট বিখ্যাত।",
  },
  {
    id: "khulna-sundarbans",
    areaKeys: ["khulna"],
    en: "The Sundarbans, home of the Royal Bengal Tiger, is the world's largest mangrove forest.",
    bn: "রয়েল বেঙ্গল টাইগারের আবাস সুন্দরবন বিশ্বের বৃহত্তম ম্যানগ্রোভ বন।",
  },
  {
    id: "generic-rivers",
    areaKeys: [],
    en: "Bangladesh has around 700 rivers.",
    bn: "বাংলাদেশে প্রায় ৭০০ নদী আছে।",
  },
];

/** Key of the nearest area within 8 km of the position, or null (then the generic facts apply). */
export function nearestArea(position: { lat: number; lng: number }): string | null {
  let best: { key: string; distance: number } | null = null;
  for (const area of AREAS) {
    const distance = haversineMeters(position, area);
    if (distance <= AREA_RADIUS_M && (!best || distance < best.distance))
      best = { key: area.key, distance };
  }
  return best?.key ?? null;
}

export function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86_400_000,
  );
}

/**
 * One fact per day per area, so it does not change on every refresh. `skip` moves to the next fact for
 * "Another one". An area without facts of its own falls back to the generic list.
 */
export function pickFact(position: { lat: number; lng: number }, date: Date, skip = 0): FunFact {
  const area = nearestArea(position);
  const local = area ? FACTS.filter((fact) => fact.areaKeys.includes(area)) : [];
  const pool = local.length ? local : FACTS.filter((fact) => fact.areaKeys.length === 0);
  // Mixing in the generic facts for "Another one" keeps small areas from repeating the same sentence.
  const all = skip > 0 ? [...pool, ...FACTS.filter((fact) => !pool.includes(fact))] : pool;
  return all[(dayOfYear(date) + skip) % all.length] as FunFact;
}
