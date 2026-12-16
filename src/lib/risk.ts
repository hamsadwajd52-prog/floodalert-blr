/**
 * Flood-risk engine.
 *
 * A deliberately simple, explainable heuristic. It is NOT a hydrological model.
 * It combines the rain that has just fallen with the rain about to fall, then
 * scales that by how flood-prone the spot is.
 *
 *   score = (rain in last 3 h + rain forecast for next 3 h) × vulnerability factor
 *
 * A short, intense burst (high mm in a single hour) overwhelms drains faster
 * than the same total spread out, so a burst bumps the level up one step.
 *
 * This file must stay free of React Native imports so it can be unit-tested
 * with plain Node (`npm test`).
 */

export type Vulnerability = 1 | 2 | 3;

export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe';

/** Ordered from least to most severe. */
export const RISK_LEVELS: readonly RiskLevel[] = ['low', 'moderate', 'high', 'severe'];

export const VULNERABILITY_FACTOR: Record<Vulnerability, number> = {
  1: 0.7,
  2: 1.0,
  3: 1.4,
};

/** Minimum score (mm, vulnerability-adjusted) for each level. */
export const LEVEL_THRESHOLDS = {
  moderate: 10,
  high: 25,
  severe: 50,
} as const;

/** Vulnerability-adjusted mm in a single hour that counts as an intense burst. */
export const BURST_MM_PER_HOUR = 25;

/** Hours looked at on each side of "now". */
export const WINDOW_HOURS = 3;

export type RainWindow = {
  /** mm that fell in the last WINDOW_HOURS hours (including the current hour). */
  past: number;
  /** mm forecast for the next WINDOW_HOURS hours. */
  next: number;
  /** Highest single-hour value across both windows. */
  peak: number;
};

export type RiskAssessment = {
  level: RiskLevel;
  /** Vulnerability-adjusted rain load in mm. */
  score: number;
  /** True when an intense single-hour burst raised the level. */
  burst: boolean;
};

function clean(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Summarise an hourly rainfall series around `nowIndex`.
 *
 * Open-Meteo hourly precipitation is the total for the hour ENDING at that
 * timestamp, so index `nowIndex` is rain that has already fallen.
 */
export function summarizeRain(
  hourly: readonly (number | null)[],
  nowIndex: number,
  windowHours: number = WINDOW_HOURS,
): RainWindow {
  let past = 0;
  let next = 0;
  let peak = 0;

  for (let i = nowIndex - windowHours + 1; i <= nowIndex + windowHours; i++) {
    if (i < 0 || i >= hourly.length) continue;
    const mm = clean(hourly[i]);
    if (i <= nowIndex) past += mm;
    else next += mm;
    peak = Math.max(peak, mm);
  }

  return { past: round1(past), next: round1(next), peak: round1(peak) };
}

export function levelForScore(score: number): RiskLevel {
  if (score >= LEVEL_THRESHOLDS.severe) return 'severe';
  if (score >= LEVEL_THRESHOLDS.high) return 'high';
  if (score >= LEVEL_THRESHOLDS.moderate) return 'moderate';
  return 'low';
}

export function assessRisk(rain: RainWindow, vulnerability: Vulnerability): RiskAssessment {
  const factor = VULNERABILITY_FACTOR[vulnerability];
  const score = round1((clean(rain.past) + clean(rain.next)) * factor);
  let level = levelForScore(score);

  const burst = clean(rain.peak) * factor >= BURST_MM_PER_HOUR && level !== 'severe';
  if (burst) {
    level = RISK_LEVELS[RISK_LEVELS.indexOf(level) + 1];
  }

  return { level, score, burst };
}

/** Higher number = more severe. Useful for sorting. */
export function riskRank(level: RiskLevel): number {
  return RISK_LEVELS.indexOf(level);
}

/**
 * A synthetic "what if" storm: `mmPerHour` of steady rain for `hours` hours,
 * ending now. Runs through the same engine as live data.
 */
export function scenarioRain(mmPerHour: number, hours: number): RainWindow {
  const series = Array.from({ length: Math.max(0, Math.round(hours)) }, () => mmPerHour);
  return summarizeRain(series, series.length - 1);
}
