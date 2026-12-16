/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { distanceKm } from './geo.ts';
import { boundsOf, circlePolygon, toLngLat, zoomForLatSpan } from './map-geometry.ts';

const CENTRE = { latitude: 12.98, longitude: 77.62 };

describe('toLngLat', () => {
  it('swaps to GeoJSON order', () => {
    assert.deepEqual(toLngLat(CENTRE), [77.62, 12.98]);
  });
});

describe('circlePolygon', () => {
  it('is a closed ring with steps + 1 points', () => {
    const ring = circlePolygon(CENTRE, 500, 32);
    assert.equal(ring.length, 33);
    assert.deepEqual(ring[0], ring[32]);
  });

  it('keeps every vertex at the requested radius', () => {
    const ring = circlePolygon(CENTRE, 500);
    for (const [longitude, latitude] of ring) {
      const km = distanceKm(CENTRE, { latitude, longitude });
      assert.ok(Math.abs(km - 0.5) < 0.005, `vertex ${km.toFixed(4)} km from centre`);
    }
  });
});

describe('boundsOf', () => {
  it('wraps all points in west/south/east/north order', () => {
    const [w, s, e, n] = boundsOf([
      { latitude: 12.9, longitude: 77.5 },
      { latitude: 13.1, longitude: 77.7 },
    ]);
    assert.ok(w < 77.5 && e > 77.7 && s < 12.9 && n > 13.1);
    assert.ok(w < e && s < n);
  });

  it('pads by a fraction of the span', () => {
    const [w, , e] = boundsOf([{ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 1 }], 0.5);
    assert.ok(Math.abs(w - -0.5) < 1e-9 && Math.abs(e - 1.5) < 1e-9);
  });

  it('gives a single point a non-empty box', () => {
    const [w, s, e, n] = boundsOf([CENTRE]);
    assert.ok(e - w > 0 && n - s > 0);
  });

  it('rejects an empty list', () => {
    assert.throws(() => boundsOf([]));
  });
});

describe('zoomForLatSpan', () => {
  it('zooms in as the span shrinks', () => {
    assert.ok(zoomForLatSpan(0.04) > zoomForLatSpan(0.28));
  });

  it('matches the city-wide and spot-level views roughly', () => {
    assert.ok(zoomForLatSpan(0.28) > 9 && zoomForLatSpan(0.28) < 11);
    assert.ok(zoomForLatSpan(0.04) > 12 && zoomForLatSpan(0.04) < 14);
  });
});
