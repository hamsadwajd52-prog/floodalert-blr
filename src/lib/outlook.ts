/**
 * City-wide rain outlook for the status header: is it raining, when does
 * rain start, or is it dry for the next day? Uses the same Open-Meteo
 * series as the risk engine. Pure, unit-tested.
 */

import { findNowIndex, type HourlyRain } from './open-meteo.ts';

/** Hourly mm below this is drizzle or model noise, not "rain" to a commuter. */
export const RAIN_MM_PER_HOUR = 0.5;

/** How far ahead the dry message looks. */
export const OUTLOOK_HOURS = 24;

/** Hours counted as "now" (the current hour and the two before it). */
const RECENT_HOURS = 3;

export type Outlook =
  | { kind: 'raining'; spots: number }
  /** First rain in the forecast; `startsAt` is the local start of that hour, e.g. "2026-12-17T15:00". */
  | { kind: 'rain-later'; startsAt: string; inHours: number }
  | { kind: 'dry'; hours: number };

export function rainOutlook(
  series: readonly HourlyRain[],
  now: Date,
  horizonHours: number = OUTLOOK_HOURS,
): Outlook | null {
  let rainingSpots = 0;
  let firstAhead: { index: number; times: readonly string[] } | null = null;
  let coveredHours = Infinity;

  for (const spot of series) {
    const nowIndex = findNowIndex(spot.times, now);
    if (nowIndex < 0) continue;

    const recent = spot.precipitation.slice(Math.max(0, nowIndex - RECENT_HOURS + 1), nowIndex + 1);
    if (recent.some((mm) => (mm ?? 0) >= RAIN_MM_PER_HOUR)) rainingSpots++;

    const last = Math.min(nowIndex + horizonHours, spot.times.length - 1);
    coveredHours = Math.min(coveredHours, last - nowIndex);
    for (let i = nowIndex + 1; i <= last; i++) {
      if ((spot.precipitation[i] ?? 0) >= RAIN_MM_PER_HOUR) {
        if (firstAhead === null || i - nowIndex < firstAhead.index) firstAhead = { index: i - nowIndex, times: spot.times.slice(nowIndex) };
        break;
      }
    }
  }

  if (coveredHours === Infinity) return null;
  if (rainingSpots > 0) return { kind: 'raining', spots: rainingSpots };
  if (firstAhead) {
    // Each value is the rain in the hour ENDING at its timestamp, so the rain
    // starts one hour earlier: the timestamp just before it.
    return { kind: 'rain-later', startsAt: firstAhead.times[firstAhead.index - 1], inHours: firstAhead.index };
  }
  return { kind: 'dry', hours: coveredHours };
}

/** "3 PM", "tomorrow 6 AM": `local` is a Bengaluru time like "2026-12-17T15:00". */
export function formatLocalHour(local: string, now: Date): string {
  const [date, time] = local.split('T');
  const hour = Number(time?.slice(0, 2));
  if (!date || !Number.isFinite(hour)) return local;
  const label = `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'AM' : 'PM'}`;
  const todayIst = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return date === todayIst ? label : `tomorrow ${label}`;
}

export function outlookMessage(outlook: Outlook, now: Date): string {
  switch (outlook.kind) {
    case 'raining':
      return outlook.spots === 1 ? 'Raining near 1 spot right now.' : `Raining near ${outlook.spots} spots right now.`;
    case 'rain-later':
      return outlook.inHours <= 1
        ? 'Rain expected within the hour.'
        : `Dry now. Rain expected from about ${formatLocalHour(outlook.startsAt, now)}.`;
    case 'dry':
      return `Dry: no rain expected in the next ${outlook.hours} hours. Green means all clear.`;
  }
}
