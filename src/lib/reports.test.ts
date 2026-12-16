/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  activeReports,
  combineRisk,
  isActive,
  normalizeNote,
  reportsNear,
  timeAgo,
  validateNewReport,
  worstDepth,
} from './reports.ts';

const now = new Date('2026-12-16T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60000).toISOString();

describe('isActive', () => {
  it('keeps reports younger than 4 hours', () => {
    assert.equal(isActive({ createdAt: minutesAgo(0) }, now), true);
    assert.equal(isActive({ createdAt: minutesAgo(239) }, now), true);
  });

  it('expires reports at 4 hours', () => {
    assert.equal(isActive({ createdAt: minutesAgo(240) }, now), false);
    assert.equal(isActive({ createdAt: minutesAgo(600) }, now), false);
  });

  it('ignores reports from the future or with bad timestamps', () => {
    assert.equal(isActive({ createdAt: minutesAgo(-5) }, now), false);
    assert.equal(isActive({ createdAt: 'yesterday' }, now), false);
  });

  it('filters a list', () => {
    const list = [{ createdAt: minutesAgo(10) }, { createdAt: minutesAgo(300) }];
    assert.deepEqual(activeReports(list, now), [list[0]]);
  });
});

describe('reportsNear', () => {
  const silkBoard = { latitude: 12.9177, longitude: 77.6238 };

  it('includes reports within 800 m and excludes farther ones', () => {
    const close = { latitude: 12.92, longitude: 77.6238 }; // ~250 m north
    const far = { latitude: 12.93, longitude: 77.6238 }; // ~1.4 km north
    assert.deepEqual(reportsNear([close, far], silkBoard), [close]);
  });
});

describe('worstDepth', () => {
  it('returns null for no reports', () => {
    assert.equal(worstDepth([]), null);
  });

  it('picks the deepest', () => {
    assert.equal(worstDepth([{ depth: 'ankle' }, { depth: 'impassable' }, { depth: 'knee' }]), 'impassable');
    assert.equal(worstDepth([{ depth: 'ankle' }, { depth: 'knee' }]), 'knee');
  });
});

describe('combineRisk', () => {
  const low = { level: 'low', score: 2, burst: false } as const;
  const severe = { level: 'severe', score: 80, burst: false } as const;

  it('passes rainfall through when there are no reports', () => {
    assert.deepEqual(combineRisk(low, null), { ...low, floor: null });
    assert.equal(combineRisk(null, null), null);
  });

  it('raises the level to the report floor', () => {
    assert.deepEqual(combineRisk(low, 'ankle'), { ...low, level: 'moderate', floor: 'ankle' });
    assert.deepEqual(combineRisk(low, 'knee'), { ...low, level: 'high', floor: 'knee' });
    assert.deepEqual(combineRisk(low, 'impassable'), { ...low, level: 'severe', floor: 'impassable' });
  });

  it('never lowers a level that rainfall already set higher', () => {
    assert.deepEqual(combineRisk(severe, 'ankle'), { ...severe, floor: null });
  });

  it('gives a level from reports alone when rainfall data is missing', () => {
    assert.deepEqual(combineRisk(null, 'knee'), { level: 'high', score: 0, burst: false, floor: 'knee' });
  });
});

describe('normalizeNote', () => {
  it('trims, collapses whitespace and drops empty notes', () => {
    assert.equal(normalizeNote('  water   up to\n the kerb '), 'water up to the kerb');
    assert.equal(normalizeNote('   '), null);
    assert.equal(normalizeNote(undefined), null);
  });

  it('caps length at 140 characters', () => {
    assert.equal(normalizeNote('x'.repeat(200))?.length, 140);
  });
});

describe('validateNewReport', () => {
  it('accepts a sensible report', () => {
    assert.equal(validateNewReport({ latitude: 12.9, longitude: 77.6, depth: 'knee' }), null);
  });

  it('rejects a missing location or depth', () => {
    assert.match(validateNewReport({ latitude: Number.NaN, longitude: 77.6, depth: 'knee' }) ?? '', /Location/);
    assert.match(validateNewReport({ latitude: 12.9, longitude: 77.6, depth: 'deep' as never }) ?? '', /deep/);
  });
});

describe('timeAgo', () => {
  it('formats minutes and hours', () => {
    assert.equal(timeAgo(minutesAgo(0), now), 'just now');
    assert.equal(timeAgo(minutesAgo(7), now), '7 min ago');
    assert.equal(timeAgo(minutesAgo(60), now), '1 h ago');
    assert.equal(timeAgo(minutesAgo(135), now), '2 h 15 min ago');
  });
});
