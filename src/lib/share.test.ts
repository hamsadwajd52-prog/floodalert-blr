/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Report } from './reports.ts';
import { mapsLink, placeShareMessage, reportShareMessage, routeShareMessage, spotShareMessage } from './share.ts';

const now = new Date('2026-12-16T12:00:00Z');
const tenMinAgo = new Date(now.getTime() - 10 * 60000).toISOString();

const silkBoard = { name: 'Silk Board Junction', area: 'BTM / HSR', latitude: 12.9177, longitude: 77.6238 };

const kneeReport: Report = {
  id: 'r1',
  latitude: 12.918,
  longitude: 77.624,
  depth: 'knee',
  note: 'Water up to the footpath',
  photoUrl: null,
  createdAt: tenMinAgo,
  answers: { trend: 'rising', traffic: 'stuck' },
  confirmations: 2,
};

describe('mapsLink', () => {
  it('builds a Google Maps link with 5 decimals', () => {
    assert.equal(mapsLink(silkBoard), 'https://maps.google.com/?q=12.91770,77.62380');
  });
});

describe('spotShareMessage', () => {
  it('includes risk, rain, reports, advice and a map link', () => {
    const text = spotShareMessage(
      { spot: silkBoard, level: 'high', rain: { past: 18, next: 12, peak: 9 }, reports: [kneeReport] },
      now,
    );
    assert.equal(
      text,
      [
        '⚠️ FloodAlert BLR: Silk Board Junction (BTM / HSR)',
        'Flood risk now: HIGH',
        'Rain: 18 mm in the last 3 h, 12 mm expected in the next 3 h',
        'Reports: 1 report nearby, worst knee-deep (latest 10 min ago)',
        'Advice: Waterlogging likely. Avoid if you can, or allow extra time.',
        'Map: https://maps.google.com/?q=12.91770,77.62380',
      ].join('\n'),
    );
  });

  it('says when risk is unknown and omits empty sections', () => {
    const text = spotShareMessage({ spot: silkBoard, level: null, rain: null, reports: [] }, now);
    assert.match(text, /not available/);
    assert.doesNotMatch(text, /Rain:|Reports:|Advice:/);
  });
});

describe('reportShareMessage', () => {
  it('describes the report with its note', () => {
    const text = reportShareMessage(kneeReport, now);
    assert.match(text, /^🚨 FloodAlert BLR: Knee-deep water reported 10 min ago/);
    assert.match(text, /Confirmed by 2 other people/);
    assert.match(text, /Water rising · Traffic stuck/);
    assert.match(text, /“Water up to the footpath”/);
    assert.match(text, /Map: https:\/\/maps\.google\.com/);
  });
});

describe('placeShareMessage', () => {
  it('lists nearby spots and reports', () => {
    const text = placeShareMessage(
      {
        name: 'Koramangala',
        coords: { latitude: 12.9352, longitude: 77.6245 },
        nearbySpots: [
          { name: 'Koramangala ST Bed', level: 'moderate', distanceKm: 0.6 },
          { name: 'Silk Board Junction', level: null, distanceKm: 2.1 },
        ],
        reports: [kneeReport],
      },
      now,
    );
    assert.match(text, /flood check around Koramangala/);
    assert.match(text, /• Koramangala ST Bed: Moderate \(600 m\)/);
    assert.match(text, /• Silk Board Junction: risk unknown \(2\.1 km\)/);
    assert.match(text, /Reports: 1 report nearby, worst knee-deep/);
  });

  it('handles a quiet area', () => {
    const text = placeShareMessage(
      { name: 'Jayanagar', coords: { latitude: 12.93, longitude: 77.58 }, nearbySpots: [], reports: [] },
      now,
    );
    assert.match(text, /No known flood-prone spots within 3 km/);
    assert.match(text, /Reports: none nearby/);
  });
});

describe('routeShareMessage', () => {
  it('lists spots on the way, reports and advice', () => {
    const text = routeShareMessage(
      {
        fromName: 'My location',
        toName: 'Bellandur',
        distanceKm: 13.3,
        durationMin: 18,
        spots: [
          { name: 'HSR Layout (Agara side)', level: 'low' },
          { name: 'Bellandur ORR (Ecospace stretch)', level: 'high' },
        ],
        reports: [kneeReport],
        worstLevel: 'high',
      },
      now,
    );
    assert.match(text, /^🚗 FloodAlert BLR: route check\nMy location → Bellandur \(13\.3 km, about 18 min\)/);
    assert.match(text, /Flood-prone spots on the way \(2\):\n• HSR Layout \(Agara side\): Low\n• Bellandur ORR \(Ecospace stretch\): High/);
    assert.match(text, /Reports: 1 report on the way, worst knee-deep/);
    assert.match(text, /Advice: Waterlogging likely/);
  });

  it('handles a clear route', () => {
    const text = routeShareMessage(
      { fromName: 'A', toName: 'B', distanceKm: 2, durationMin: 5, spots: [], reports: [], worstLevel: null },
      now,
    );
    assert.match(text, /No known flood-prone spots on the way\./);
    assert.doesNotMatch(text, /Reports:|Advice:/);
  });
});
