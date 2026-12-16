/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { distanceKm, formatDistance } from './geo.ts';
import { buildForecastUrl, findNowIndex, parseForecastResponse } from './open-meteo.ts';

describe('buildForecastUrl', () => {
  it('requests every point in one call', () => {
    const url = new URL(
      buildForecastUrl([
        { latitude: 12.9177, longitude: 77.6238 },
        { latitude: 13.088, longitude: 77.585 },
      ]),
    );
    assert.equal(url.searchParams.get('latitude'), '12.9177,13.0880');
    assert.equal(url.searchParams.get('longitude'), '77.6238,77.5850');
    assert.equal(url.searchParams.get('hourly'), 'precipitation');
    assert.equal(url.searchParams.get('timezone'), 'Asia/Kolkata');
  });
});

describe('parseForecastResponse', () => {
  const location = { hourly: { time: ['2026-12-16T00:00'], precipitation: [1.2] } };

  it('accepts a single object for one location', () => {
    assert.deepEqual(parseForecastResponse(location, 1), [
      { times: ['2026-12-16T00:00'], precipitation: [1.2] },
    ]);
  });

  it('accepts an array for several locations', () => {
    assert.equal(parseForecastResponse([location, location], 2).length, 2);
  });

  it('rejects a response with the wrong number of locations', () => {
    assert.throws(() => parseForecastResponse([location], 2), /Expected 2/);
  });

  it('rejects malformed hourly data', () => {
    assert.throws(
      () => parseForecastResponse({ hourly: { time: ['a', 'b'], precipitation: [1] } }, 1),
      /Malformed/,
    );
    assert.throws(() => parseForecastResponse({ error: true, reason: 'x' }, 1), /Malformed/);
  });
});

describe('findNowIndex', () => {
  const times = ['2026-12-16T10:00', '2026-12-16T11:00', '2026-12-16T12:00'];

  it('picks the latest hour at or before now (times are IST)', () => {
    // 11:30 IST = 06:00 UTC
    assert.equal(findNowIndex(times, new Date('2026-12-16T06:00:00Z')), 1);
    // exactly 12:00 IST
    assert.equal(findNowIndex(times, new Date('2026-12-16T06:30:00Z')), 2);
  });

  it('returns -1 when every hour is in the future', () => {
    assert.equal(findNowIndex(times, new Date('2026-12-16T00:00:00Z')), -1);
  });
});

describe('geo', () => {
  it('measures distance between Silk Board and KR Circle (~7 km)', () => {
    const km = distanceKm(
      { latitude: 12.9177, longitude: 77.6238 },
      { latitude: 12.9748, longitude: 77.5853 },
    );
    assert.ok(km > 6 && km < 8, `got ${km}`);
  });

  it('formats distances for display', () => {
    assert.equal(formatDistance(0.42), '420 m');
    assert.equal(formatDistance(3.456), '3.5 km');
    assert.equal(formatDistance(12.7), '13 km');
  });
});
