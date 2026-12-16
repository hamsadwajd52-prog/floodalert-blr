/**
 * Text for the phone's share sheet (WhatsApp, SMS, email...).
 * Plain text only: it must read well anywhere. No React Native imports.
 */

import { DEPTH_STYLE } from '../constants/report-style.ts';
import { RISK_STYLE } from '../constants/risk-style.ts';
import { formatDistance, type Coordinates } from './geo.ts';
import { describeAnswers } from './questions.ts';
import { confidenceLabel, isUrgent, timeAgo, worstDepth, type Depth, type Report } from './reports.ts';
import type { RainWindow, RiskLevel } from './risk.ts';

const APP = 'FloodAlert BLR';

export function mapsLink({ latitude, longitude }: Coordinates): string {
  return `https://maps.google.com/?q=${latitude.toFixed(5)},${longitude.toFixed(5)}`;
}

function riskLine(level: RiskLevel | null): string {
  return level ? `Flood risk now: ${RISK_STYLE[level].label.toUpperCase()}` : 'Flood risk now: not available (no rainfall data yet)';
}

function reportsLine(reports: readonly Report[], now: Date): string | null {
  const worst = worstDepth(reports);
  if (!worst) return null;
  const count = reports.length === 1 ? '1 report' : `${reports.length} reports`;
  return `Reports: ${count} nearby, worst ${DEPTH_STYLE[worst].label.toLowerCase()} (latest ${timeAgo(reports[0].createdAt, now)})`;
}

export type SpotShareInput = {
  spot: Coordinates & { name: string; area: string };
  level: RiskLevel | null;
  /** Null when rainfall data is not loaded. */
  rain: RainWindow | null;
  reports: readonly Report[];
};

export function spotShareMessage({ spot, level, rain, reports }: SpotShareInput, now: Date = new Date()): string {
  const lines = [`⚠️ ${APP}: ${spot.name} (${spot.area})`, riskLine(level)];
  if (rain) lines.push(`Rain: ${rain.past} mm in the last 3 h, ${rain.next} mm expected in the next 3 h`);
  const r = reportsLine(reports, now);
  if (r) lines.push(r);
  if (level) lines.push(`Advice: ${RISK_STYLE[level].advice}`);
  lines.push(`Map: ${mapsLink(spot)}`);
  return lines.join('\n');
}

export function reportShareMessage(report: Report, now: Date = new Date()): string {
  const prefix = isUrgent(report) ? '🚨' : '💧';
  const lines = [`${prefix} ${APP}: ${DEPTH_STYLE[report.depth].label} water reported ${timeAgo(report.createdAt, now)}`];
  lines.push(confidenceLabel(report));
  const facts = describeAnswers(report.answers);
  if (facts.length) lines.push(facts.join(' · '));
  if (report.note) lines.push(`“${report.note}”`);
  lines.push(DEPTH_STYLE[report.depth].description, `Map: ${mapsLink(report)}`);
  return lines.join('\n');
}

export type PlaceShareInput = {
  name: string;
  coords: Coordinates;
  nearbySpots: readonly { name: string; level: RiskLevel | null; distanceKm: number }[];
  reports: readonly Report[];
};

export function placeShareMessage({ name, coords, nearbySpots, reports }: PlaceShareInput, now: Date = new Date()): string {
  const lines = [`⚠️ ${APP}: flood check around ${name}`];
  if (nearbySpots.length === 0) {
    lines.push('No known flood-prone spots within 3 km.');
  } else {
    lines.push('Nearest flood-prone spots:');
    for (const s of nearbySpots) {
      const level = s.level ? RISK_STYLE[s.level].label : 'risk unknown';
      lines.push(`• ${s.name}: ${level} (${formatDistance(s.distanceKm)})`);
    }
  }
  const r = reportsLine(reports, now);
  lines.push(r ?? 'Reports: none nearby in the last 4 hours');
  lines.push(`Map: ${mapsLink(coords)}`);
  return lines.join('\n');
}

export type RouteShareInput = {
  fromName: string;
  toName: string;
  distanceKm: number;
  durationMin: number;
  spots: readonly { name: string; level: RiskLevel | null }[];
  reports: readonly Report[];
  worstLevel: RiskLevel | null;
};

export function routeShareMessage(input: RouteShareInput, now: Date = new Date()): string {
  const lines = [
    `🚗 ${APP}: route check`,
    `${input.fromName} → ${input.toName} (${input.distanceKm} km, about ${input.durationMin} min)`,
  ];
  if (input.spots.length === 0) {
    lines.push('No known flood-prone spots on the way.');
  } else {
    lines.push(`Flood-prone spots on the way (${input.spots.length}):`);
    for (const s of input.spots) lines.push(`• ${s.name}: ${s.level ? RISK_STYLE[s.level].label : 'risk unknown'}`);
  }
  const r = reportsLine(input.reports, now);
  if (r) lines.push(r.replace('nearby', 'on the way'));
  if (input.worstLevel) lines.push(`Advice: ${RISK_STYLE[input.worstLevel].advice}`);
  return lines.join('\n');
}

/** Re-exported so UI code can label the worst report without importing twice. */
export type { Depth };
