/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  alongRoute,
  buildRouteUrl,
  distanceToRouteKm,
  distanceToSegmentKm,
  nearestRouteIndex,
  parseRouteResponse,
  routeVerdict,
} from './route.ts';

const a = { latitude: 12.9, longitude: 77.6 };
const b = { latitude: 12.9, longitude: 77.7 }; // ~10.8 km east of a

describe('buildRouteUrl', () => {
  it('orders coordinates as longitude,latitude for OSRM', () => {
    assert.equal(
      buildRouteUrl(a, b),
      'https://router.project-osrm.org/route/v1/driving/77.600000,12.900000;77.700000,12.900000?overview=full&geometries=geojson',
    );
  });
});

describe('parseRouteResponse', () => {
  it('converts GeoJSON [lon, lat] pairs and rounds distance/duration', () => {
    const route = parseRouteResponse({
      code: 'Ok',
      routes: [{ distance: 12345, duration: 1510, geometry: { coordinates: [[77.6, 12.9], [77.7, 12.9]] } }],
    });
    assert.deepEqual(route, { coords: [a, b], distanceKm: 12.3, durationMin: 25 });
  });

  it('rejects errors and empty results', () => {
    assert.throws(() => parseRouteResponse({ code: 'NoRoute', message: 'Impossible route.' }), /Impossible route/);
    assert.throws(() => parseRouteResponse({ code: 'Ok', routes: [] }), /No route/);
    assert.throws(() => parseRouteResponse({ code: 'Ok', routes: [{ geometry: { coordinates: [[1, 2]] } }] }), /geometry/);
  });
});

describe('distanceToSegmentKm', () => {
  it('is zero for a point on the segment', () => {
    assert.ok(distanceToSegmentKm({ latitude: 12.9, longitude: 77.65 }, a, b) < 0.001);
  });

  it('measures perpendicular distance to the middle of the segment', () => {
    // 0.01° of latitude ≈ 1.11 km
    const d = distanceToSegmentKm({ latitude: 12.91, longitude: 77.65 }, a, b);
    assert.ok(d > 1.1 && d < 1.12, `got ${d}`);
  });

  it('clamps to the endpoints beyond the segment', () => {
    const d = distanceToSegmentKm({ latitude: 12.9, longitude: 77.5 }, a, b); // 0.1° west of a
    assert.ok(d > 10.5 && d < 11, `got ${d}`);
  });

  it('handles a zero-length segment', () => {
    const d = distanceToSegmentKm({ latitude: 12.91, longitude: 77.6 }, a, a);
    assert.ok(d > 1.1 && d < 1.12, `got ${d}`);
  });
});

describe('alongRoute', () => {
  const route = [a, { latitude: 12.9, longitude: 77.65 }, b];
  const items = [
    { id: 'end', latitude: 12.901, longitude: 77.699 }, // ~0.15 km from the route near b
    { id: 'start', latitude: 12.9005, longitude: 77.61 }, // ~0.06 km from the route near a
    { id: 'far', latitude: 12.95, longitude: 77.65 }, // ~5.5 km north
  ];

  it('keeps items within the threshold, ordered start to finish', () => {
    assert.deepEqual(
      alongRoute(items, route, 0.3).map((n) => n.item.id),
      ['start', 'end'],
    );
  });

  it('reports the distance to the route', () => {
    const [start] = alongRoute(items, route, 0.3);
    assert.ok(start.distanceKm > 0.04 && start.distanceKm < 0.07, `got ${start.distanceKm}`);
  });

  it('returns nothing for an empty route', () => {
    assert.deepEqual(alongRoute(items, [], 1), []);
    assert.equal(distanceToRouteKm(a, []), Number.POSITIVE_INFINITY);
  });

  it('orders by nearest route point', () => {
    assert.equal(nearestRouteIndex({ latitude: 12.9, longitude: 77.69 }, route), 2);
  });
});

describe('routeVerdict', () => {
  it('describes the worst spot on the route', () => {
    assert.equal(routeVerdict(null, 0), 'No known flood-prone spots on this route.');
    assert.match(routeVerdict('low', 1), /1 flood-prone spot, all looking clear/);
    assert.match(routeVerdict('high', 2), /2 flood-prone spots\. Waterlogging likely/);
    assert.match(routeVerdict('severe', 3), /avoid this route/);
    assert.match(routeVerdict(null, 1), /Risk unknown/);
  });

  it('mentions reported water on the way', () => {
    assert.equal(
      routeVerdict('high', 0, 1),
      'No known flood-prone spots on this route, but water has been reported on the way.',
    );
    assert.match(routeVerdict('high', 2, 2), /Passes 2 flood-prone spots, and water has been reported at 2 places on the way\. Waterlogging likely/);
  });
});
