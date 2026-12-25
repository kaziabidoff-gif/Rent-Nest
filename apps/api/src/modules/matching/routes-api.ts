type TravelMode = "DRIVE" | "TRANSIT" | "WALK" | "BICYCLE";

type RouteMatch = { durationSeconds: number; distanceMeters: number };
type ListingOrigin = { latitude: number; longitude: number };

export class RoutesApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "RoutesApiError";
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function seconds(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(value);
  return match ? Number(match[1]) : null;
}

async function computeRoute(
  origin: ListingOrigin,
  destination: string,
  travelMode: TravelMode,
  apiKey: string,
): Promise<RouteMatch | null> {
  let response: Response;
  try {
    response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
      },
      body: JSON.stringify({
        origin: {
          location: { latLng: { latitude: origin.latitude, longitude: origin.longitude } },
        },
        destination: { address: destination },
        travelMode,
        regionCode: "BD",
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new RoutesApiError(
      502,
      "ROUTES_API_UNAVAILABLE",
      "Route estimates are temporarily unavailable. Please try again.",
    );
  }

  if (response.status === 429)
    throw new RoutesApiError(
      503,
      "ROUTES_API_RATE_LIMITED",
      "Route estimates are busy. Please try again shortly.",
    );
  if (!response.ok)
    throw new RoutesApiError(
      502,
      "ROUTES_API_UNAVAILABLE",
      "Route estimates are temporarily unavailable. Check the Google Maps API key and try again.",
    );

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new RoutesApiError(
      502,
      "ROUTES_API_INVALID_RESPONSE",
      "Google Routes returned an invalid response.",
    );
  }
  const routes = record(body)?.routes;
  const first = Array.isArray(routes) ? record(routes[0]) : null;
  if (!first) return null;
  const durationSeconds = seconds(first.duration);
  const distanceMeters = first.distanceMeters;
  if (
    durationSeconds === null ||
    typeof distanceMeters !== "number" ||
    !Number.isFinite(distanceMeters)
  ) {
    throw new RoutesApiError(
      502,
      "ROUTES_API_INVALID_RESPONSE",
      "Google Routes returned incomplete route details.",
    );
  }
  return { durationSeconds, distanceMeters };
}

/** Computes a bounded number of routes so one search cannot fan out across the whole inventory. */
export async function rankByCommute<T extends ListingOrigin>(
  listings: T[],
  destination: string,
  travelMode: TravelMode,
): Promise<Array<{ listing: T; route: RouteMatch }>> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey)
    throw new RoutesApiError(
      503,
      "ROUTES_API_NOT_CONFIGURED",
      "Google Routes is not configured. Add GOOGLE_MAPS_API_KEY to the API environment.",
    );

  const ranked: Array<{ listing: T; route: RouteMatch }> = [];
  let failure: RoutesApiError | null = null;
  for (let start = 0; start < listings.length; start += 10) {
    const batch = listings.slice(start, start + 10);
    const results = await Promise.all(
      batch.map(async (listing) => {
        try {
          return { listing, route: await computeRoute(listing, destination, travelMode, apiKey) };
        } catch (error) {
          if (error instanceof RoutesApiError) {
            failure ??= error;
            return null;
          }
          failure ??= new RoutesApiError(
            502,
            "ROUTES_API_UNAVAILABLE",
            "Route estimates are temporarily unavailable. Please try again.",
          );
          return null;
        }
      }),
    );
    for (const result of results)
      if (result?.route) ranked.push({ listing: result.listing, route: result.route });
  }

  if (!ranked.length && failure) throw failure;
  return ranked.sort((a, b) => a.route.durationSeconds - b.route.durationSeconds);
}
