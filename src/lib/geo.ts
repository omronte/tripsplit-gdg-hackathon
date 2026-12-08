import type { TravelMode } from "./constants";

export interface LatLng {
  lat: number | null;
  lng: number | null;
}

/** Great-circle distance in km. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Rough door-to-door profile per mode: how much longer the real path is than
 * a straight line, average moving speed, and fixed overhead (airports etc.).
 */
const PROFILE: Record<TravelMode, { detour: number; kmh: number; overheadMin: number }> = {
  car: { detour: 1.3, kmh: 55, overheadMin: 0 },
  bus: { detour: 1.3, kmh: 42, overheadMin: 15 },
  train: { detour: 1.25, kmh: 58, overheadMin: 20 },
  flight: { detour: 1.05, kmh: 650, overheadMin: 150 },
  bike: { detour: 1.3, kmh: 40, overheadMin: 0 },
  walk: { detour: 1.25, kmh: 4.5, overheadMin: 0 },
  ferry: { detour: 1.15, kmh: 25, overheadMin: 30 },
  other: { detour: 1.3, kmh: 45, overheadMin: 0 },
};

function roundMinutes(m: number) {
  if (m < 60) return Math.max(5, Math.round(m / 5) * 5);
  if (m < 6 * 60) return Math.round(m / 15) * 15;
  return Math.round(m / 30) * 30;
}

/**
 * Offline travel estimate between two stops for a mode. Deterministic and
 * free (no routing API), so it always works; shown as "≈" in the UI.
 * Returns null when either stop has no coordinates.
 */
export function estimateLeg(from: LatLng, to: LatLng, mode: TravelMode | null) {
  if (from.lat == null || from.lng == null || to.lat == null || to.lng == null) return null;
  const straight = haversineKm({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng });
  const p = PROFILE[mode ?? "car"];
  const km = Math.round(straight * p.detour);
  const minutes = mode ? roundMinutes((km / p.kmh) * 60 + p.overheadMin) : null;
  return { km, minutes };
}

/** Suggested mode for a distance — used as a gentle hint only. */
export function suggestMode(km: number): TravelMode {
  if (km < 3) return "walk";
  if (km < 60) return "car";
  if (km < 600) return "train";
  return "flight";
}
