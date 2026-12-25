import {
  classify,
  overpassFilterLines,
  type InsightCategoryConfig,
  type InsightCategoryId,
} from "./neighbourhood.categories";
import { INSIGHT_ELEMENT_CAP, MAP_FACILITY_CAP } from "./neighbourhood.config";

export class UpstreamUnavailableError extends Error {}

export type Bounds = { north: number; south: number; east: number; west: number };
export type Point = { latitude: number; longitude: number };

export type RawPlace = {
  id: string; // "<osmType>/<osmId>"
  sourceId: string;
  name: string | null;
  nameBn: string | null;
  category: InsightCategoryId;
  subtype: string;
  subtypeLabel: string;
  latitude: number;
  longitude: number;
  address: string | null;
};

/** Swap this to use a self-hosted Overpass, a paid POI API or a database snapshot. */
export interface InsightsProvider {
  fetchAround(
    point: Point,
    radiusM: number,
    categories: readonly InsightCategoryConfig[],
  ): Promise<RawPlace[]>;
  fetchBounds(
    bounds: Bounds,
    categories: readonly InsightCategoryConfig[],
  ): Promise<{ places: RawPlace[]; truncated: boolean }>;
}

const num = (value: number) => {
  if (!Number.isFinite(value)) throw new Error("Non-finite coordinate");
  return value.toFixed(7);
};

export function buildAroundQuery(
  point: Point,
  radiusM: number,
  categories: readonly InsightCategoryConfig[],
): string {
  if (!Number.isInteger(radiusM) || radiusM <= 0) throw new Error("Invalid radius");
  const area = `(around:${radiusM},${num(point.latitude)},${num(point.longitude)})`;
  return `[out:json][timeout:20][maxsize:33554432];\n(\n  ${overpassFilterLines(categories, area).join("\n  ")}\n);\nout center tags ${INSIGHT_ELEMENT_CAP};`;
}

export function buildBoundsQuery(
  bounds: Bounds,
  categories: readonly InsightCategoryConfig[],
): string {
  const area = `(${num(bounds.south)},${num(bounds.west)},${num(bounds.north)},${num(bounds.east)})`;
  return `[out:json][timeout:20][maxsize:33554432];\n(\n  ${overpassFilterLines(categories, area).join("\n  ")}\n);\nout center tags ${MAP_FACILITY_CAP};`;
}

const clean = (value: string | undefined, max: number): string | null => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
};

type OverpassElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

/** Turns raw Overpass elements into places. All tag text is untrusted and length-capped. */
export function parseElements(
  elements: OverpassElement[],
  categories: readonly InsightCategoryConfig[],
): RawPlace[] {
  const seen = new Set<string>();
  const places: RawPlace[] = [];
  for (const element of elements) {
    if (
      !element ||
      !["node", "way", "relation"].includes(element.type ?? "") ||
      typeof element.id !== "number"
    )
      continue;
    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    )
      continue;
    const id = `${element.type}/${element.id}`;
    if (seen.has(id)) continue;
    const tags = element.tags ?? {};
    const match = classify(tags, categories);
    if (!match) continue;
    seen.add(id);
    const street = clean(tags["addr:street"], 160);
    const house = clean(tags["addr:housenumber"], 20);
    places.push({
      id,
      sourceId: String(element.id),
      name: clean(tags["name:en"] ?? tags.name, 120),
      nameBn: clean(tags["name:bn"], 120),
      category: match.category.id,
      subtype: match.subtype,
      subtypeLabel: match.label.en,
      latitude,
      longitude,
      address: street ? (house ? `${house} ${street}` : street).slice(0, 160) : null,
    });
  }
  return places;
}

const PRIMARY_URL = "https://overpass-api.de/api/interpreter";
const FALLBACK_URL = "https://overpass.openstreetmap.fr/api/interpreter";

/** A variable left blank, as `.env.example` leaves them, counts as not set. */
function setting(name: string) {
  return process.env[name]?.trim() || undefined;
}

/** Minimal concurrency gate: at most `limit` running, a small queue, then fail fast. */
class Gate {
  private running = 0;
  private readonly queue: Array<() => void> = [];
  constructor(
    private readonly limit: number,
    private readonly maxQueue: number,
  ) {}
  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.running >= this.limit) {
      if (this.queue.length >= this.maxQueue)
        throw new UpstreamUnavailableError("Overpass queue is full");
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.running += 1;
    try {
      return await task();
    } finally {
      this.running -= 1;
      this.queue.shift()?.();
    }
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class OverpassProvider implements InsightsProvider {
  private readonly gate = new Gate(2, 10);
  constructor(
    private readonly options: {
      urls?: string[];
      userAgent?: string;
      retryDelayMs?: number;
      timeoutMs?: number;
    } = {},
  ) {}

  private urls() {
    if (this.options.urls) return this.options.urls;
    const primary = setting("OVERPASS_URL") ?? PRIMARY_URL;
    const fallbacks = (setting("OVERPASS_FALLBACK_URLS") ?? FALLBACK_URL)
      .split(",")
      .map((url) => url.trim())
      .filter((url) => url && url !== primary);
    return [primary, ...fallbacks];
  }

  private async post(url: string, query: string): Promise<{ elements?: OverpassElement[] }> {
    const started = Date.now();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent":
            this.options.userAgent ??
            setting("OVERPASS_USER_AGENT") ??
            setting("GEOCODING_USER_AGENT") ??
            "RentAndNest/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 20_000),
      }).catch(() => null);
      if (response?.ok) {
        try {
          const body = (await response.json()) as { elements?: OverpassElement[] };
          // Some servers answer 200 with an error body (bans, runtime errors). That is a failure, not "no places".
          if (!Array.isArray(body?.elements))
            throw new UpstreamUnavailableError("Overpass returned no elements");
          return body;
        } catch {
          throw new UpstreamUnavailableError("Overpass returned an unusable response");
        }
      }
      const status = response?.status ?? 0;
      console.warn(
        `[neighbourhood] overpass status=${status} attempt=${attempt + 1} durationMs=${Date.now() - started}`,
      );
      if (attempt === 0 && (status === 429 || status === 504)) {
        await sleep(this.options.retryDelayMs ?? 1_500);
        continue;
      }
      break;
    }
    throw new UpstreamUnavailableError("Overpass request failed");
  }

  private async query(query: string) {
    return this.gate.run(async () => {
      let lastError: unknown = new UpstreamUnavailableError("No Overpass URL configured");
      for (const url of this.urls()) {
        try {
          return await this.post(url, query);
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    });
  }

  async fetchAround(point: Point, radiusM: number, categories: readonly InsightCategoryConfig[]) {
    const raw = await this.query(buildAroundQuery(point, radiusM, categories));
    return parseElements(raw.elements ?? [], categories);
  }

  async fetchBounds(bounds: Bounds, categories: readonly InsightCategoryConfig[]) {
    const raw = await this.query(buildBoundsQuery(bounds, categories));
    const elements = raw.elements ?? [];
    return {
      places: parseElements(elements, categories),
      truncated: elements.length >= MAP_FACILITY_CAP,
    };
  }
}
