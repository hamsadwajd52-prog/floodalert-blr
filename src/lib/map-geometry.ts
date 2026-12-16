import type { Coordinates } from './geo.ts';

/** GeoJSON position: [longitude, latitude]. */
export type LngLat = [number, number];

/** West, south, east, north: the bounds shape MapLibre's camera expects. */
export type LngLatBounds = [number, number, number, number];

const EARTH_RADIUS_M = 6_371_000;

export function toLngLat(point: Coordinates): LngLat {
  return [point.longitude, point.latitude];
}

/**
 * A polygon ring approximating a circle of `radiusM` metres around `centre`.
 * Vector maps size circle layers in pixels, so a ground-true radius needs a
 * polygon. Closed ring (first point repeated), counter-clockwise.
 */
export function circlePolygon(centre: Coordinates, radiusM: number, steps = 48): LngLat[] {
  const lat = (centre.latitude * Math.PI) / 180;
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLon = dLat / Math.max(Math.cos(lat), 1e-6);
  const ring: LngLat[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    ring.push([centre.longitude + dLon * Math.cos(angle), centre.latitude + dLat * Math.sin(angle)]);
  }
  ring.push(ring[0]);
  return ring;
}

/** Bounding box of a set of points, padded by a fraction of its span. */
export function boundsOf(points: readonly Coordinates[], padFraction = 0): LngLatBounds {
  if (points.length === 0) throw new Error('boundsOf needs at least one point');
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const p of points) {
    west = Math.min(west, p.longitude);
    east = Math.max(east, p.longitude);
    south = Math.min(south, p.latitude);
    north = Math.max(north, p.latitude);
  }
  // A zero-span box (single point) still needs some area to fit to.
  const padLon = Math.max((east - west) * padFraction, 0.002);
  const padLat = Math.max((north - south) * padFraction, 0.002);
  return [west - padLon, south - padLat, east + padLon, north + padLat];
}

/**
 * Web-Mercator zoom level at which `spanDegrees` of latitude fills a view of
 * `viewHeightPx`. Used to translate the old region-based deltas into zooms.
 */
export function zoomForLatSpan(spanDegrees: number, viewHeightPx = 700, tileSize = 512): number {
  const worldPx = (viewHeightPx * 180) / spanDegrees;
  return Math.log2(worldPx / tileSize);
}
