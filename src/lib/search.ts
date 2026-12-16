/**
 * Searching for places and flood-prone spots.
 * No React Native imports, so this is unit-tested in plain Node.
 */

import { distanceKm, type Coordinates } from './geo.ts';

export const BENGALURU_CENTER: Coordinates = { latitude: 12.9716, longitude: 77.5946 };

/** Geocoder results farther than this from the city centre are ignored. */
export const CITY_RADIUS_KM = 40;

export function normalizeQuery(query: string): string {
  return query.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

type Named = { name: string; area: string };

/**
 * Spots whose name or area contains every word of the query.
 * Spots whose name starts with the query come first.
 */
export function matchSpots<T extends Named>(query: string, spots: readonly T[], limit: number = 6): T[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const words = q.split(' ');

  const scored: { spot: T; score: number }[] = [];
  for (const spot of spots) {
    const name = normalizeQuery(spot.name);
    const area = normalizeQuery(spot.area);
    const haystack = `${name} ${area}`;
    if (!words.every((w) => haystack.includes(w))) continue;
    let score = 2;
    if (name.startsWith(q)) score = 0;
    else if (name.includes(q) || area.startsWith(q)) score = 1;
    scored.push({ spot, score });
  }

  return scored
    .sort((a, b) => a.score - b.score || a.spot.name.localeCompare(b.spot.name))
    .slice(0, limit)
    .map((s) => s.spot);
}

export type Nearest<T> = { item: T; distanceKm: number };

/** Items within `radiusKm` of `point`, nearest first. */
export function nearest<T extends Coordinates>(
  point: Coordinates,
  items: readonly T[],
  radiusKm: number,
  limit: number = 3,
): Nearest<T>[] {
  return items
    .map((item) => ({ item, distanceKm: distanceKm(point, item) }))
    .filter((n) => n.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

export function withinCity(coords: Coordinates): boolean {
  return distanceKm(coords, BENGALURU_CENTER) <= CITY_RADIUS_KM;
}

/** Bias a free-text query towards Bengaluru before sending it to a geocoder. */
export function geocoderQuery(query: string): string {
  const trimmed = query.trim();
  if (/bengaluru|bangalore|karnataka/i.test(trimmed)) return trimmed;
  return `${trimmed}, Bengaluru, Karnataka, India`;
}
