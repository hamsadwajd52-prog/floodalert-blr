/**
 * Crowdsourced waterlogging reports.
 *
 * A report is a person saying "there is water here, this deep, right now".
 * Reports are short-lived (REPORT_TTL_HOURS) because water drains away, and
 * they act as a FLOOR on a spot's risk level: a forecast can raise the level
 * further, but a fresh eyewitness report never lets it fall below the floor.
 *
 * No React Native imports here, so this file is unit-tested in plain Node.
 */

import { distanceKm, type Coordinates } from './geo.ts';
import type { Answers } from './questions.ts';
import { RISK_LEVELS, riskRank, type RiskAssessment, type RiskLevel } from './risk.ts';

export type Depth = 'ankle' | 'knee' | 'impassable';

/** Ordered from least to most severe. */
export const DEPTHS: readonly Depth[] = ['ankle', 'knee', 'impassable'];

export type Report = Coordinates & {
  id: string;
  depth: Depth;
  note: string | null;
  photoUrl: string | null;
  /** ISO 8601 timestamp. */
  createdAt: string;
  /** One-tap questionnaire answers; may be empty. */
  answers: Answers;
  /** Number of OTHER devices that tapped "I see this too". */
  confirmations: number;
};

export type NewReport = Coordinates & {
  depth: Depth;
  note?: string;
  answers?: Answers;
};

/** How long a report stays on the map. */
export const REPORT_TTL_HOURS = 4;

/** A report this close to a spot counts as being at that spot. */
export const SPOT_RADIUS_KM = 0.8;

export const MAX_NOTE_LENGTH = 140;

/** The lowest risk level a spot can have while a report of this depth is active nearby. */
export const DEPTH_FLOOR: Record<Depth, RiskLevel> = {
  ankle: 'moderate',
  knee: 'high',
  impassable: 'severe',
};

export function isActive(report: Pick<Report, 'createdAt'>, now: Date = new Date()): boolean {
  const created = Date.parse(report.createdAt);
  if (Number.isNaN(created)) return false;
  const ageMs = now.getTime() - created;
  return ageMs >= 0 && ageMs < REPORT_TTL_HOURS * 60 * 60 * 1000;
}

export function activeReports<T extends Pick<Report, 'createdAt'>>(reports: readonly T[], now: Date = new Date()): T[] {
  return reports.filter((r) => isActive(r, now));
}

export function reportsNear<T extends Coordinates>(
  reports: readonly T[],
  point: Coordinates,
  radiusKm: number = SPOT_RADIUS_KM,
): T[] {
  return reports.filter((r) => distanceKm(r, point) <= radiusKm);
}

export function worstDepth(reports: readonly Pick<Report, 'depth'>[]): Depth | null {
  let worst: Depth | null = null;
  for (const { depth } of reports) {
    if (worst === null || DEPTHS.indexOf(depth) > DEPTHS.indexOf(worst)) worst = depth;
  }
  return worst;
}

export type CombinedRisk = RiskAssessment & {
  /** Set when nearby reports raised the level above what rainfall alone gave. */
  floor: Depth | null;
};

/**
 * Combine a rainfall-based assessment with the worst active report nearby.
 * `rainfall` may be null when no rainfall data is available yet.
 */
export function combineRisk(rainfall: RiskAssessment | null, depth: Depth | null): CombinedRisk | null {
  if (depth === null) return rainfall ? { ...rainfall, floor: null } : null;

  const floorLevel = DEPTH_FLOOR[depth];
  if (rainfall === null) {
    return { level: floorLevel, score: 0, burst: false, floor: depth };
  }
  if (riskRank(rainfall.level) >= riskRank(floorLevel)) {
    return { ...rainfall, floor: null };
  }
  return { ...rainfall, level: RISK_LEVELS[riskRank(floorLevel)], floor: depth };
}

export function normalizeNote(note: string | undefined | null): string | null {
  const trimmed = (note ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_NOTE_LENGTH);
}

/** Validate user input before it reaches a store. Returns an error message or null. */
export function validateNewReport(input: NewReport): string | null {
  if (!DEPTHS.includes(input.depth)) return 'Choose how deep the water is.';
  if (!Number.isFinite(input.latitude) || Math.abs(input.latitude) > 90) return 'Location is missing.';
  if (!Number.isFinite(input.longitude) || Math.abs(input.longitude) > 180) return 'Location is missing.';
  return null;
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min ago` : `${hours} h ago`;
}

/** The reporter plus everyone who confirmed. */
export function peopleCount(report: Pick<Report, 'confirmations'>): number {
  return 1 + Math.max(0, report.confirmations);
}

export function confidenceLabel(report: Pick<Report, 'confirmations'>): string {
  const others = Math.max(0, report.confirmations);
  if (others === 0) return 'Unconfirmed · 1 report';
  if (others === 1) return 'Confirmed by 1 other person';
  return `Confirmed by ${others} other people`;
}

/** Needs quick attention: deep, rising, or blocking the road. */
export function isUrgent(report: Pick<Report, 'depth' | 'answers'>): boolean {
  const a = report.answers ?? {};
  return report.depth === 'impassable' || a.trend === 'rising' || a.traffic === 'closed' || a.vehicles === 'none';
}

/** A new report this close to, and this soon after, an existing one is the same event. */
export const DUPLICATE_RADIUS_KM = 0.1;
export const DUPLICATE_WINDOW_MIN = 30;

/** The newest recent report at this location, if any, so the user can confirm it instead. */
export function findDuplicate<T extends Report>(reports: readonly T[], point: Coordinates, now: Date = new Date()): T | null {
  const cutoff = now.getTime() - DUPLICATE_WINDOW_MIN * 60000;
  const candidates = reports
    .filter((r) => Date.parse(r.createdAt) >= cutoff && isActive(r, now) && distanceKm(r, point) <= DUPLICATE_RADIUS_KM)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return candidates[0] ?? null;
}

/** Reports closer than this are drawn as one marker. */
export const CLUSTER_RADIUS_KM = 0.15;

export type ReportCluster = {
  /** Id of the lead (newest) report; stable key for the marker. */
  id: string;
  latitude: number;
  longitude: number;
  lead: Report;
  reports: Report[];
  /** Reporters plus confirmers across the cluster. */
  people: number;
  worst: Depth;
  urgent: boolean;
};

/** Greedy clustering, newest report first; good enough for a few hundred points. */
export function clusterReports(reports: readonly Report[]): ReportCluster[] {
  const sorted = [...reports].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const clusters: ReportCluster[] = [];
  for (const report of sorted) {
    const home = clusters.find((c) => distanceKm(c, report) <= CLUSTER_RADIUS_KM);
    if (home) {
      home.reports.push(report);
      home.people += peopleCount(report);
      home.worst = worstDepth(home.reports) ?? home.worst;
      home.urgent = home.urgent || isUrgent(report);
    } else {
      clusters.push({
        id: report.id,
        latitude: report.latitude,
        longitude: report.longitude,
        lead: report,
        reports: [report],
        people: peopleCount(report),
        worst: report.depth,
        urgent: isUrgent(report),
      });
    }
  }
  return clusters;
}
