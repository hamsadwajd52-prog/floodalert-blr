/**
 * Route checking: which flood-prone spots and reports lie along a path.
 * No React Native imports, so this is unit-tested in plain Node.
 */

import { distanceKm, type Coordinates } from './geo.ts';
import type { RiskLevel } from './risk.ts';

/** A spot this close to the route counts as being on it. */
export const SPOT_ON_ROUTE_KM = 0.3;
/** A report this close to the route counts as being on it. */
export const REPORT_ON_ROUTE_KM = 0.2;

const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';

export type RouteGeometry = {
  /** Ordered points along the route. */
  coords: Coordinates[];
  distanceKm: number;
  durationMin: number;
};

export function buildRouteUrl(from: Coordinates, to: Coordinates): string {
  const pair = (c: Coordinates) => `${c.longitude.toFixed(6)},${c.latitude.toFixed(6)}`;
  return `${OSRM_URL}/${pair(from)};${pair(to)}?overview=full&geometries=geojson`;
}

export function parseRouteResponse(json: unknown): RouteGeometry {
  const body = json as {
    code?: string;
    message?: string;
    routes?: { distance?: number; duration?: number; geometry?: { coordinates?: unknown } }[];
  };
  if (body?.code !== 'Ok' || !body.routes?.length) {
    throw new Error(body?.message || `No route found (${body?.code ?? 'bad response'})`);
  }
  const route = body.routes[0];
  const raw = route.geometry?.coordinates;
  if (!Array.isArray(raw) || raw.length < 2) throw new Error('Route has no geometry');
  const coords = raw.map((p) => {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number') {
      throw new Error('Route has malformed geometry');
    }
    return { longitude: p[0], latitude: p[1] };
  });
  return {
    coords,
    distanceKm: Math.round(((route.distance ?? 0) / 1000) * 10) / 10,
    durationMin: Math.round((route.duration ?? 0) / 60),
  };
}

export async function fetchRoute(from: Coordinates, to: Coordinates, signal?: AbortSignal): Promise<RouteGeometry> {
  const response = await fetch(buildRouteUrl(from, to), { signal });
  if (!response.ok && response.status !== 400) {
    throw new Error(`Routing service unavailable (${response.status})`);
  }
  return parseRouteResponse(await response.json());
}

/**
 * Shortest distance from `point` to the segment a–b, in km.
 * Uses an equirectangular projection: accurate enough at city scale.
 */
export function distanceToSegmentKm(point: Coordinates, a: Coordinates, b: Coordinates): number {
  const cosLat = Math.cos((point.latitude * Math.PI) / 180);
  const px = point.longitude * cosLat;
  const py = point.latitude;
  const ax = a.longitude * cosLat;
  const ay = a.latitude;
  const bx = b.longitude * cosLat;
  const by = b.latitude;

  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));

  const closest = {
    longitude: (ax + t * dx) / cosLat,
    latitude: ay + t * dy,
  };
  return distanceKm(point, closest);
}

export function distanceToRouteKm(point: Coordinates, route: readonly Coordinates[]): number {
  if (route.length === 0) return Number.POSITIVE_INFINITY;
  if (route.length === 1) return distanceKm(point, route[0]);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < route.length; i++) {
    best = Math.min(best, distanceToSegmentKm(point, route[i - 1], route[i]));
  }
  return best;
}

/**
 * Index of the route point nearest to `point`. Used to order items along the
 * route from start to finish.
 */
export function nearestRouteIndex(point: Coordinates, route: readonly Coordinates[]): number {
  let bestIndex = 0;
  let best = Number.POSITIVE_INFINITY;
  route.forEach((p, i) => {
    const d = distanceKm(point, p);
    if (d < best) {
      best = d;
      bestIndex = i;
    }
  });
  return bestIndex;
}

export type AlongRoute<T> = { item: T; distanceKm: number; order: number };

/** Items within `thresholdKm` of the route, ordered from start to finish. */
export function alongRoute<T extends Coordinates>(
  items: readonly T[],
  route: readonly Coordinates[],
  thresholdKm: number,
): AlongRoute<T>[] {
  return items
    .map((item) => ({ item, distanceKm: distanceToRouteKm(item, route), order: 0 }))
    .filter((n) => n.distanceKm <= thresholdKm)
    .map((n) => ({ ...n, order: nearestRouteIndex(n.item, route) }))
    .sort((a, b) => a.order - b.order);
}

/** One-line summary for a checked route. */
export function routeVerdict(worstLevel: RiskLevel | null, spotCount: number, reportCount: number = 0): string {
  const spots = spotCount === 1 ? '1 flood-prone spot' : `${spotCount} flood-prone spots`;
  const water = reportCount === 1 ? 'water has been reported on the way' : `water has been reported at ${reportCount} places on the way`;

  if (spotCount === 0) {
    if (reportCount === 0) return 'No known flood-prone spots on this route.';
    return `No known flood-prone spots on this route, but ${water}.`;
  }
  const opening = reportCount > 0 ? `Passes ${spots}, and ${water}.` : `Passes ${spots}.`;
  switch (worstLevel) {
    case 'severe':
      return `${opening} Flooding likely: avoid this route if you can.`;
    case 'high':
      return `${opening} Waterlogging likely: allow extra time or consider another route.`;
    case 'moderate':
      return `${opening} Expect puddles and slow traffic.`;
    case 'low':
      return `Passes ${spots}, all looking clear right now.`;
    default:
      return `${opening} Risk unknown until rainfall data loads.`;
  }
}
