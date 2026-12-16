/**
 * Rainfall data from Open-Meteo (https://open-meteo.com).
 * Free, no API key. Data licensed CC BY 4.0, which requires attribution in the app.
 *
 * No React Native imports here, so the parsing can be unit-tested in Node.
 */

import type { Coordinates } from './geo.ts';

export type HourlyRain = {
  /** Local Bengaluru times, e.g. "2026-12-16T14:00". */
  times: string[];
  /** mm of rain in the hour ending at the matching time. */
  precipitation: (number | null)[];
};

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const IST_OFFSET = '+05:30';

export function buildForecastUrl(points: readonly Coordinates[]): string {
  const params = new URLSearchParams({
    latitude: points.map((p) => p.latitude.toFixed(4)).join(','),
    longitude: points.map((p) => p.longitude.toFixed(4)).join(','),
    hourly: 'precipitation',
    past_days: '1',
    forecast_days: '2',
    timezone: 'Asia/Kolkata',
  });
  return `${FORECAST_URL}?${params.toString()}`;
}

type RawLocation = {
  hourly?: { time?: unknown; precipitation?: unknown };
};

/**
 * Open-Meteo returns a single object for one location and an array for
 * several. Normalise to one HourlyRain per requested point, in order.
 */
export function parseForecastResponse(json: unknown, expectedCount: number): HourlyRain[] {
  const list = (Array.isArray(json) ? json : [json]) as RawLocation[];
  if (list.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} locations from Open-Meteo, got ${list.length}`);
  }
  return list.map((loc, i) => {
    const times = loc?.hourly?.time;
    const precipitation = loc?.hourly?.precipitation;
    if (!Array.isArray(times) || !Array.isArray(precipitation) || times.length !== precipitation.length) {
      throw new Error(`Malformed hourly data for location ${i}`);
    }
    return {
      times: times as string[],
      precipitation: precipitation as (number | null)[],
    };
  });
}

/** Index of the latest hourly timestamp at or before `now`, or -1 if none. */
export function findNowIndex(times: readonly string[], now: Date): number {
  const nowMs = now.getTime();
  let found = -1;
  for (let i = 0; i < times.length; i++) {
    const t = Date.parse(`${times[i]}:00${IST_OFFSET}`);
    if (Number.isNaN(t)) continue;
    if (t <= nowMs) found = i;
    else break;
  }
  return found;
}

export async function fetchHourlyRain(
  points: readonly Coordinates[],
  signal?: AbortSignal,
): Promise<HourlyRain[]> {
  const response = await fetch(buildForecastUrl(points), { signal });
  if (!response.ok) {
    throw new Error(`Open-Meteo request failed (${response.status})`);
  }
  return parseForecastResponse(await response.json(), points.length);
}
