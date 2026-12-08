import "server-only";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { stops } from "@/db/schema";
import { haversineKm } from "@/lib/geo";
import { searchPlaces } from "@/lib/places";

type Point = { lat: number; lng: number };

/** A typed name that lands further than this from every other stop is almost surely a fuzzy mismatch. */
const MAX_KM_FROM_ROUTE = 4000;

/** The other stops on the map, used to bias and sanity-check a lookup. */
export interface RouteContext {
  points: Point[];
  /** Drop matches further than this from every point (default 4000 km). */
  maxKm?: number;
}

/**
 * Best-effort coordinates for a place name. Never throws and never waits more
 * than ~2.5s — a slow or failing geocoder must not block saving a stop.
 * With the route's other stops, results are biased toward them and implausibly distant matches are dropped
 * (a pin on the wrong continent is worse than no pin). Picked suggestions bypass this.
 */
export async function geocode(name: string, route?: RouteContext | null): Promise<Point | null> {
  const points = route?.points ?? [];
  const near = points.length
    ? {
        lat: points.reduce((a, p) => a + p.lat, 0) / points.length,
        lng: points.reduce((a, p) => a + p.lng, 0) / points.length,
      }
    : null;
  try {
    const [hit] = await searchPlaces(name, { signal: AbortSignal.timeout(2500), limit: 1, near });
    if (!hit) return null;
    if (
      points.length &&
      Math.min(...points.map((p) => haversineKm(p, hit))) > (route?.maxKm ?? MAX_KM_FROM_ROUTE)
    )
      return null;
    return { lat: hit.lat, lng: hit.lng };
  } catch {
    return null;
  }
}

/** The trip's stops already on the map, except `excludeStopId` (the one being looked up). */
export async function routeContext(tripId: string, excludeStopId?: string): Promise<RouteContext> {
  const rows = await db
    .select({ lat: stops.lat, lng: stops.lng })
    .from(stops)
    .where(
      and(
        eq(stops.tripId, tripId),
        isNotNull(stops.lat),
        isNotNull(stops.lng),
        excludeStopId ? ne(stops.id, excludeStopId) : undefined,
      ),
    );
  return { points: rows.map((r) => ({ lat: r.lat!, lng: r.lng! })) };
}
