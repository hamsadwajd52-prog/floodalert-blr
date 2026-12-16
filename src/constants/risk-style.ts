import type { RiskLevel } from '@/lib/risk';

type RiskStyle = {
  label: string;
  /** Solid colour for pins, badges and borders. */
  color: string;
  /** Text colour that stays readable on `color`. */
  onColor: string;
  /** Translucent fill for map circles. */
  fill: string;
  advice: string;
};

export const RISK_STYLE: Record<RiskLevel, RiskStyle> = {
  low: {
    label: 'Low',
    color: '#2F9E44',
    onColor: '#FFFFFF',
    fill: 'rgba(47, 158, 68, 0.18)',
    advice: 'No flooding expected.',
  },
  moderate: {
    label: 'Moderate',
    color: '#F2B705',
    onColor: '#1A1A1A',
    fill: 'rgba(242, 183, 5, 0.25)',
    advice: 'Puddles and slow traffic likely. Keep an eye on the sky.',
  },
  high: {
    label: 'High',
    color: '#E8590C',
    onColor: '#FFFFFF',
    fill: 'rgba(232, 89, 12, 0.28)',
    advice: 'Waterlogging likely. Avoid if you can, or allow extra time.',
  },
  severe: {
    label: 'Severe',
    color: '#C92A2A',
    onColor: '#FFFFFF',
    fill: 'rgba(201, 42, 42, 0.32)',
    advice: 'Flooding likely. Avoid this spot and never drive into an underpass with water.',
  },
};

export const SPOT_TYPE_LABEL = {
  junction: 'Junction',
  underpass: 'Underpass',
  road: 'Road stretch',
  layout: 'Residential area',
} as const;
