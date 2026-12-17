/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addPlace,
  ALERT_COOLDOWN_HOURS,
  alertMessage,
  assessPlace,
  MAX_SAVED_PLACES,
  parseSavedPlaces,
  placeSummary,
  planAlerts,
  shouldAlertLevel,
  type PlaceRisk,
  type SavedPlace,
  type SpotRisk,
} from './watch.ts';

const now = new Date('2026-12-16T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();

// Roughly 1 km of latitude is 0.009 degrees.
const home: SavedPlace = { id: 'home', name: 'Home', latitude: 12.9, longitude: 77.6, createdAt: hoursAgo(48) };
const spot = (id: string, kmNorth: number, level: SpotRisk['level']): SpotRisk => ({
  id,
  name: id,
  latitude: 12.9 + kmNorth * 0.009,
  longitude: 77.6,
  level,
});

describe('assessPlace', () => {
  it('takes the worst known spot within 2 km', () => {
    const risk = assessPlace(home, [spot('a', 0.5, 'moderate'), spot('b', 1.5, 'high'), spot('c', 5, 'severe')], []);
    assert.equal(risk.level, 'high');
    assert.equal(risk.worstSpot?.id, 'b');
    assert.equal(risk.spotCount, 2);
  });

  it('prefers the nearer spot when levels tie', () => {
    const risk = assessPlace(home, [spot('far', 1.8, 'high'), spot('near', 0.3, 'high')], []);
    assert.equal(risk.worstSpot?.id, 'near');
  });

  it('is unknown when nothing is nearby', () => {
    const risk = assessPlace(home, [spot('c', 5, 'severe')], []);
    assert.equal(risk.level, null);
    assert.equal(risk.spotCount, 0);
  });

  it('raises the level for water reported at the place', () => {
    const report = { latitude: 12.9, longitude: 77.6, depth: 'impassable' as const };
    const risk = assessPlace(home, [spot('a', 0.5, 'low')], [report]);
    assert.equal(risk.level, 'severe');
    assert.equal(risk.reportedDepth, 'impassable');
    assert.equal(risk.reportCount, 1);
  });

  it('ignores reports more than 800 m away', () => {
    const report = { latitude: 12.9 + 0.009 * 1.2, longitude: 77.6, depth: 'knee' as const };
    assert.equal(assessPlace(home, [], [report]).level, null);
  });

  it('treats a saved spot as distance zero', () => {
    const saved: SavedPlace = { ...home, spotId: 'a' };
    const risk = assessPlace(saved, [spot('a', 0.001, 'severe')], []);
    assert.equal(risk.worstSpot?.distanceKm, 0);
  });
});

describe('shouldAlertLevel', () => {
  it('alerts at high and severe only', () => {
    assert.deepEqual(
      (['low', 'moderate', 'high', 'severe', null] as const).map(shouldAlertLevel),
      [false, false, true, true, false],
    );
  });
});

const riskAt = (level: PlaceRisk['level'], place: SavedPlace = home): PlaceRisk => ({
  place,
  level,
  worstSpot: null,
  spotCount: 1,
  reportedDepth: null,
  reportCount: 0,
});

describe('planAlerts', () => {
  it('alerts the first time a place reaches high', () => {
    const { toSend, log } = planAlerts([riskAt('high')], {}, now);
    assert.equal(toSend.length, 1);
    assert.deepEqual(log.home, { level: 'high', at: now.toISOString() });
  });

  it('does not alert below high', () => {
    assert.equal(planAlerts([riskAt('moderate')], {}, now).toSend.length, 0);
  });

  it('stays quiet during the cooldown at the same level', () => {
    const { toSend, log } = planAlerts([riskAt('high')], { home: { level: 'high', at: hoursAgo(1) } }, now);
    assert.equal(toSend.length, 0);
    assert.equal(log.home.at, hoursAgo(1));
  });

  it('alerts again when the place gets worse', () => {
    const { toSend } = planAlerts([riskAt('severe')], { home: { level: 'high', at: hoursAgo(1) } }, now);
    assert.equal(toSend.length, 1);
  });

  it('alerts again after the cooldown', () => {
    const { toSend } = planAlerts(
      [riskAt('high')],
      { home: { level: 'high', at: hoursAgo(ALERT_COOLDOWN_HOURS + 0.1) } },
      now,
    );
    assert.equal(toSend.length, 1);
  });

  it('keeps a recent entry while the level dips, so flapping does not re-alert', () => {
    const first = planAlerts([riskAt('moderate')], { home: { level: 'high', at: hoursAgo(1) } }, now);
    assert.ok(first.log.home);
    const second = planAlerts([riskAt('high')], first.log, now);
    assert.equal(second.toSend.length, 0);
  });

  it('drops entries for removed places', () => {
    const { log } = planAlerts([], { gone: { level: 'severe', at: hoursAgo(1) } }, now);
    assert.deepEqual(log, {});
  });
});

describe('alertMessage', () => {
  it('names the place, the worst spot and the reports', () => {
    const risk: PlaceRisk = {
      ...riskAt('high'),
      worstSpot: { ...spot('Silk Board Junction', 1.2, 'high'), distanceKm: 1.2 },
      reportedDepth: 'knee',
      reportCount: 2,
    };
    const { title, body } = alertMessage(risk);
    assert.equal(title, 'High flood risk near Home');
    assert.match(body, /Silk Board Junction \(1\.2 km away\) is at High risk/);
    assert.match(body, /2 reports of knee-deep water/);
    assert.match(body, /Avoid underpasses/);
  });

  it('supports a prefix and a calm message', () => {
    const { title, body } = alertMessage(riskAt('low'), 'Test: ');
    assert.equal(title, 'Test: Low flood risk near Home');
    assert.equal(body, 'No flooding expected right now.');
  });
});

describe('placeSummary', () => {
  it('explains an empty neighbourhood', () => {
    assert.match(placeSummary({ ...riskAt(null), spotCount: 0 }), /No known flood spot within 2 km/);
  });
});

describe('addPlace', () => {
  const other = (i: number): SavedPlace => ({ ...home, id: `p${i}`, latitude: 12 + i * 0.1 });

  it('adds a new place', () => {
    const result = addPlace([], home);
    assert.equal(result.error, null);
    assert.equal(result.places.length, 1);
  });

  it('rejects a place within 100 m of a saved one', () => {
    const result = addPlace([home], { ...home, id: 'x', latitude: 12.9005 });
    assert.match(result.error ?? '', /Already saved as “Home”/);
  });

  it('rejects the same spot twice', () => {
    const result = addPlace([{ ...home, spotId: 's' }], { ...other(3), spotId: 's' });
    assert.ok(result.error);
  });

  it(`caps the list at ${MAX_SAVED_PLACES}`, () => {
    const full = Array.from({ length: MAX_SAVED_PLACES }, (_, i) => other(i));
    assert.match(addPlace(full, other(9)).error ?? '', /up to 5/);
  });
});

describe('parseSavedPlaces', () => {
  it('drops malformed entries and survives bad JSON', () => {
    assert.deepEqual(parseSavedPlaces(null), []);
    assert.deepEqual(parseSavedPlaces('not json'), []);
    const parsed = parseSavedPlaces(JSON.stringify([home, { id: 1 }, { ...home, id: 'b', latitude: 'x' }]));
    assert.deepEqual(parsed, [home]);
  });
});
