import * as Location from 'expo-location';

import { FLOOD_SPOTS } from '@/data/flood-spots';
import type { Coordinates } from '@/lib/geo';
import { geocoderQuery, matchSpots, normalizeQuery, withinCity } from '@/lib/search';

export type ResolvedPlace = Coordinates & {
  name: string;
  /** Set when the query matched a known flood-prone spot. */
  spotId?: string;
};

/**
 * Turn free text into a point in Bengaluru.
 * A query that clearly names a known spot resolves to that spot without a
 * network call; anything else goes to the phone's geocoder.
 * Returns null when nothing in the city matches.
 */
export async function resolvePlace(query: string): Promise<ResolvedPlace | null> {
  const q = query.trim();
  if (!q) return null;

  const [spot] = matchSpots(q, FLOOD_SPOTS, 1);
  if (spot && normalizeQuery(spot.name).startsWith(normalizeQuery(q))) {
    return { name: spot.name, latitude: spot.latitude, longitude: spot.longitude, spotId: spot.id };
  }

  const results = await Location.geocodeAsync(geocoderQuery(q));
  const hit = results.find(withinCity);
  return hit ? { name: q, latitude: hit.latitude, longitude: hit.longitude } : null;
}
