import type { Depth } from '@/lib/reports';

type DepthStyle = {
  label: string;
  short: string;
  description: string;
  color: string;
};

export const DEPTH_STYLE: Record<Depth, DepthStyle> = {
  ankle: {
    label: 'Ankle-deep',
    short: 'Ankle',
    description: 'Puddles, splashing, passable on foot and by two-wheeler.',
    color: '#4DABF7',
  },
  knee: {
    label: 'Knee-deep',
    short: 'Knee',
    description: 'Hard to cross; two-wheelers and small cars should avoid.',
    color: '#1C7ED6',
  },
  impassable: {
    label: 'Impassable',
    short: 'Blocked',
    description: 'Road blocked or dangerous. Do not attempt.',
    color: '#5F3DC4',
  },
};
