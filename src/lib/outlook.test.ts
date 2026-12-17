/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { HourlyRain } from './open-meteo.ts';
import { formatLocalHour, outlookMessage, rainOutlook } from './outlook.ts';

// 2026-12-17 12:30 IST. Series start at 00:00 IST that day, hourly, 48 h.
const now = new Date('2026-12-17T07:00:00Z');
const times = Array.from({ length: 48 }, (_, h) => {
  const day = h < 24 ? '17' : '18';
  return `2026-12-${day}T${String(h % 24).padStart(2, '0')}:00`;
});
const NOW_INDEX = 12; // "12:00" is the latest hour at or before 12:30

function spot(rain: Record<number, number> = {}): HourlyRain {
  return { times, precipitation: times.map((_, i) => rain[i] ?? 0) };
}

describe('rainOutlook', () => {
  it('is dry when nothing falls in the next 24 hours', () => {
    assert.deepEqual(rainOutlook([spot(), spot()], now), { kind: 'dry', hours: 24 });
  });

  it('ignores drizzle below 0.5 mm/h', () => {
    assert.equal(rainOutlook([spot({ [NOW_INDEX + 2]: 0.3 })], now)?.kind, 'dry');
  });

  it('counts spots where it rained in the last 3 hours', () => {
    const outlook = rainOutlook([spot({ [NOW_INDEX]: 4 }), spot({ [NOW_INDEX - 2]: 1 }), spot({ [NOW_INDEX - 3]: 9 })], now);
    assert.deepEqual(outlook, { kind: 'raining', spots: 2 });
  });

  it('finds the earliest rain across spots, starting one hour before its timestamp', () => {
    const outlook = rainOutlook([spot({ [NOW_INDEX + 5]: 2 }), spot({ [NOW_INDEX + 3]: 1 })], now);
    assert.deepEqual(outlook, { kind: 'rain-later', startsAt: times[NOW_INDEX + 2], inHours: 3 });
  });

  it('only looks as far as the horizon', () => {
    assert.equal(rainOutlook([spot({ [NOW_INDEX + 30]: 5 })], now)?.kind, 'dry');
  });

  it('reports fewer hours when the forecast runs out', () => {
    const late = new Date('2026-12-18T13:00:00Z'); // 18:30 IST on the last day
    assert.deepEqual(rainOutlook([spot()], late), { kind: 'dry', hours: 5 });
  });

  it('returns null without usable data', () => {
    assert.equal(rainOutlook([], now), null);
    assert.equal(rainOutlook([spot()], new Date('2020-01-01T00:00:00Z')), null);
  });
});

describe('formatLocalHour', () => {
  it('formats today and tomorrow', () => {
    assert.equal(formatLocalHour('2026-12-17T15:00', now), '3 PM');
    assert.equal(formatLocalHour('2026-12-17T00:00', now), '12 AM');
    assert.equal(formatLocalHour('2026-12-18T06:00', now), 'tomorrow 6 AM');
  });
});

describe('outlookMessage', () => {
  it('reads naturally', () => {
    assert.equal(outlookMessage({ kind: 'dry', hours: 24 }, now), 'Dry: no rain expected in the next 24 hours. Green means all clear.');
    assert.equal(outlookMessage({ kind: 'raining', spots: 3 }, now), 'Raining near 3 spots right now.');
    assert.equal(
      outlookMessage({ kind: 'rain-later', startsAt: '2026-12-17T16:00', inHours: 4 }, now),
      'Dry now. Rain expected from about 4 PM.',
    );
    assert.equal(outlookMessage({ kind: 'rain-later', startsAt: '2026-12-17T12:00', inHours: 1 }, now), 'Rain expected within the hour.');
  });
});
