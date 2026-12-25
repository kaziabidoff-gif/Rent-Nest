/** Names the neighbourhood a position is in, from the launch areas. No outside service is asked. */
import { type Lang } from "@/shared/i18n";
import { haversineMeters } from "../map/components/geo";
import { type Point } from "./explore-items";

export const DEFAULT_POINT: Point = { lat: 23.7561, lng: 90.3747 };

const AREAS: Array<{ lat: number; lng: number; en: string; bn: string }> = [
  { ...DEFAULT_POINT, en: "Dhanmondi 27", bn: "ধানমন্ডি ২৭" },
  { lat: 23.7412, lng: 90.3742, en: "Dhanmondi", bn: "ধানমন্ডি" },
  { lat: 23.7662, lng: 90.3589, en: "Mohammadpur", bn: "মোহাম্মদপুর" },
  { lat: 23.7575, lng: 90.3896, en: "Farmgate", bn: "ফার্মগেট" },
  { lat: 23.7937, lng: 90.4043, en: "Banani", bn: "বনানী" },
  { lat: 23.7925, lng: 90.4078, en: "Gulshan", bn: "গুলশান" },
  { lat: 23.8223, lng: 90.3654, en: "Mirpur", bn: "মিরপুর" },
  { lat: 23.8759, lng: 90.3795, en: "Uttara", bn: "উত্তরা" },
  { lat: 23.7104, lng: 90.4074, en: "Old Dhaka", bn: "পুরান ঢাকা" },
];

/** The closest launch area within 2.5 km, or null when the person is somewhere else. */
export function nearestArea(point: Point, lang: Lang): string | null {
  const [closest] = AREAS.map((area) => ({ area, meters: haversineMeters(point, area) })).sort(
    (first, second) => first.meters - second.meters,
  );
  return closest.meters <= 2500 ? closest.area[lang] : null;
}
