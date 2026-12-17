/**
 * Saved places and flood alerts: what a saved place's risk is, and when to
 * notify about it. Pure, so it is unit-tested in Node and shared by the
 * Alerts screen (foreground) and the background check.
 */

import { distanceKm, type Coordinates } from './geo.ts';
import { DEPTH_FLOOR, reportsNear, SPOT_RADIUS_KM, worstDepth, type Depth } from './reports.ts';
import { riskRank, type RiskLevel } from './risk.ts';

export type SavedPlace = Coordinates & {
  id: string;
  name: string;
  /** Set when the saved place is one of the known flood-prone spots. */
  spotId?: string;
  createdAt: string;
};

export const MAX_SAVED_PLACES = 5;

/** Known spots this close to a saved place count towards its risk. */
export const WATCH_RADIUS_KM = 2;

/** Notify when a saved place reaches this level or worse. */
export const ALERT_LEVEL: RiskLevel = 'high';

/** Don't repeat an alert for the same place at the same level within this window. */
export const ALERT_COOLDOWN_HOURS = 6;

/** The minimum a background check needs to know about a spot. */
export type SpotRisk = Coordinates & {
  id: string;
  name: string;
  level: RiskLevel | null;
};

export type PlaceRisk = {
  place: SavedPlace;
  /** Worst of nearby spots and reports at the place; null when nothing is known. */
  level: RiskLevel | null;
  /** The nearby spot with the worst level, nearest first on ties. */
  worstSpot: (SpotRisk & { distanceKm: number }) | null;
  /** Number of known spots within WATCH_RADIUS_KM. */
  spotCount: number;
  /** Worst water depth reported within SPOT_RADIUS_KM of the place itself. */
  reportedDepth: Depth | null;
  reportCount: number;
};

function worseLevel(a: RiskLevel | null, b: RiskLevel | null): RiskLevel | null {
  if (a === null) return b;
  if (b === null) return a;
  return riskRank(b) > riskRank(a) ? b : a;
}

export function assessPlace(
  place: SavedPlace,
  spots: readonly SpotRisk[],
  activeReports: readonly (Coordinates & { depth: Depth })[],
): PlaceRisk {
  const nearby = spots
    .map((spot) => ({ ...spot, distanceKm: spot.id === place.spotId ? 0 : distanceKm(place, spot) }))
    .filter((s) => s.distanceKm <= WATCH_RADIUS_KM)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  let worstSpot: PlaceRisk['worstSpot'] = null;
  for (const spot of nearby) {
    if (spot.level === null) continue;
    if (worstSpot === null || riskRank(spot.level) > riskRank(worstSpot.level ?? 'low')) worstSpot = spot;
  }

  const reports = reportsNear(activeReports, place, SPOT_RADIUS_KM);
  const reportedDepth = worstDepth(reports);
  const level = worseLevel(worstSpot?.level ?? null, reportedDepth ? DEPTH_FLOOR[reportedDepth] : null);

  return { place, level, worstSpot, spotCount: nearby.length, reportedDepth, reportCount: reports.length };
}

export function shouldAlertLevel(level: RiskLevel | null): level is RiskLevel {
  return level !== null && riskRank(level) >= riskRank(ALERT_LEVEL);
}

/** The last alert sent per saved place id. */
export type AlertLog = Record<string, { level: RiskLevel; at: string }>;

/**
 * Decide which places to notify about, and the log to store afterwards.
 * A place alerts when it is at ALERT_LEVEL or worse and either it has not
 * alerted recently, or it got worse since the last alert.
 */
export function planAlerts(
  risks: readonly PlaceRisk[],
  log: AlertLog,
  now: Date = new Date(),
): { toSend: PlaceRisk[]; log: AlertLog } {
  const cooldownMs = ALERT_COOLDOWN_HOURS * 3_600_000;
  const next: AlertLog = {};
  const toSend: PlaceRisk[] = [];
  const known = new Set(risks.map((r) => r.place.id));

  for (const risk of risks) {
    const previous = log[risk.place.id];
    const recent = previous !== undefined && now.getTime() - Date.parse(previous.at) < cooldownMs;

    if (shouldAlertLevel(risk.level) && (!recent || riskRank(risk.level) > riskRank(previous.level))) {
      toSend.push(risk);
      next[risk.place.id] = { level: risk.level, at: now.toISOString() };
    } else if (recent) {
      next[risk.place.id] = previous;
    }
  }

  // Entries for removed places are dropped; expired entries are not carried over.
  for (const id of Object.keys(next)) if (!known.has(id)) delete next[id];
  return { toSend, log: next };
}

const LEVEL_WORD: Record<RiskLevel, string> = { low: 'Low', moderate: 'Moderate', high: 'High', severe: 'Severe' };
const DEPTH_WORD: Record<Depth, string> = { ankle: 'ankle-deep', knee: 'knee-deep', impassable: 'impassable' };

export function alertMessage(risk: PlaceRisk, prefix = ''): { title: string; body: string } {
  const level = risk.level ?? 'low';
  const title = `${prefix}${LEVEL_WORD[level]} flood risk near ${risk.place.name}`;
  const parts: string[] = [];

  if (risk.worstSpot && risk.worstSpot.level !== null) {
    const where =
      risk.worstSpot.distanceKm < 0.05
        ? risk.worstSpot.name
        : `${risk.worstSpot.name} (${risk.worstSpot.distanceKm.toFixed(1)} km away)`;
    parts.push(`${where} is at ${LEVEL_WORD[risk.worstSpot.level]} risk.`);
  }
  if (risk.reportedDepth) {
    parts.push(
      `${risk.reportCount === 1 ? 'Someone reported' : `${risk.reportCount} reports of`} ${DEPTH_WORD[risk.reportedDepth]} water nearby.`,
    );
  }
  if (riskRank(level) >= riskRank('high')) parts.push('Avoid underpasses and allow extra time.');
  else if (parts.length === 0) parts.push('No flooding expected right now.');

  return { title, body: parts.join(' ') };
}

/** One line for lists: why the place has the level it has. */
export function placeSummary(risk: PlaceRisk): string {
  if (risk.spotCount === 0 && risk.reportedDepth === null) {
    return `No known flood spot within ${WATCH_RADIUS_KM} km; watching for water reports.`;
  }
  const bits: string[] = [];
  if (risk.worstSpot) {
    bits.push(
      risk.worstSpot.distanceKm < 0.05
        ? `${risk.worstSpot.name}`
        : `worst nearby: ${risk.worstSpot.name}, ${risk.worstSpot.distanceKm.toFixed(1)} km`,
    );
  } else {
    bits.push(`${risk.spotCount} spot${risk.spotCount === 1 ? '' : 's'} within ${WATCH_RADIUS_KM} km`);
  }
  if (risk.reportedDepth) bits.push(`${DEPTH_WORD[risk.reportedDepth]} water reported`);
  return bits.join(' · ');
}

/** Add a place unless it is already saved (same spot, or within 100 m). */
export function addPlace(
  places: readonly SavedPlace[],
  place: SavedPlace,
): { places: SavedPlace[]; error: string | null } {
  const duplicate = places.find(
    (p) => (place.spotId !== undefined && p.spotId === place.spotId) || distanceKm(p, place) < 0.1,
  );
  if (duplicate) return { places: [...places], error: `Already saved as “${duplicate.name}”.` };
  if (places.length >= MAX_SAVED_PLACES) {
    return { places: [...places], error: `You can save up to ${MAX_SAVED_PLACES} places. Remove one first.` };
  }
  return { places: [...places, place], error: null };
}

/** Parse stored JSON defensively: bad entries are dropped, not fatal. */
export function parseSavedPlaces(raw: string | null): SavedPlace[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (p): p is SavedPlace =>
          typeof p === 'object' &&
          p !== null &&
          typeof p.id === 'string' &&
          typeof p.name === 'string' &&
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude),
      )
      .slice(0, MAX_SAVED_PLACES);
  } catch {
    return [];
  }
}
