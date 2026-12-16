/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  activeReports,
  clusterReports,
  combineRisk,
  confidenceLabel,
  findDuplicate,
  isUrgent,
  isActive,
  normalizeNote,
  reportsNear,
  timeAgo,
  validateNewReport,
  worstDepth,
  type Report,
} from './reports.ts';
import { describeAnswers, normalizeAnswers } from './questions.ts';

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

function report(partial: Partial<Report> & Pick<Report, 'id' | 'latitude' | 'longitude'>): Report {
  return { depth: 'ankle', note: null, photoUrl: null, createdAt: minutesAgo(5), answers: {}, confirmations: 0, ...partial };
}

describe('confidenceLabel', () => {
  it('counts other people', () => {
    assert.equal(confidenceLabel({ confirmations: 0 }), 'Unconfirmed · 1 report');
    assert.equal(confidenceLabel({ confirmations: 1 }), 'Confirmed by 1 other person');
    assert.equal(confidenceLabel({ confirmations: 4 }), 'Confirmed by 4 other people');
  });
});

describe('isUrgent', () => {
  it('flags deep, rising or blocking water', () => {
    assert.equal(isUrgent({ depth: 'ankle', answers: {} }), false);
    assert.equal(isUrgent({ depth: 'impassable', answers: {} }), true);
    assert.equal(isUrgent({ depth: 'ankle', answers: { trend: 'rising' } }), true);
    assert.equal(isUrgent({ depth: 'knee', answers: { traffic: 'closed' } }), true);
    assert.equal(isUrgent({ depth: 'knee', answers: { traffic: 'slow', trend: 'falling' } }), false);
  });
});

describe('findDuplicate', () => {
  const here = { latitude: 12.9177, longitude: 77.6238 };

  it('returns the newest report within 100 m from the last 30 minutes', () => {
    const older = report({ id: 'older', ...here, createdAt: minutesAgo(20) });
    const newer = report({ id: 'newer', latitude: 12.9182, longitude: 77.6238, createdAt: minutesAgo(3) }); // ~55 m
    assert.equal(findDuplicate([older, newer], here, now)?.id, 'newer');
  });

  it('ignores far or old reports', () => {
    const far = report({ id: 'far', latitude: 12.92, longitude: 77.6238 }); // ~250 m
    const old = report({ id: 'old', ...here, createdAt: minutesAgo(45) });
    assert.equal(findDuplicate([far, old], here, now), null);
  });
});

describe('clusterReports', () => {
  it('groups reports within 150 m, led by the newest, and sums people', () => {
    const a = report({ id: 'a', latitude: 12.9177, longitude: 77.6238, createdAt: minutesAgo(10), confirmations: 2 });
    const b = report({ id: 'b', latitude: 12.9185, longitude: 77.6238, createdAt: minutesAgo(2), depth: 'knee' }); // ~90 m
    const c = report({ id: 'c', latitude: 12.93, longitude: 77.6238, createdAt: minutesAgo(1) }); // ~1.4 km
    const clusters = clusterReports([a, b, c]);
    assert.equal(clusters.length, 2);
    const near = clusters.find((cl) => cl.reports.length === 2);
    assert.ok(near);
    assert.equal(near.lead.id, 'b');
    assert.equal(near.people, 4); // b (1) + a (1 + 2 confirmations)
    assert.equal(near.worst, 'knee');
  });

  it('marks a cluster urgent when any report is', () => {
    const calm = report({ id: 'calm', latitude: 12.9177, longitude: 77.6238, createdAt: minutesAgo(1) });
    const rising = report({ id: 'rising', latitude: 12.9178, longitude: 77.6238, createdAt: minutesAgo(9), answers: { trend: 'rising' } });
    assert.equal(clusterReports([calm, rising])[0].urgent, true);
  });
});

describe('questions', () => {
  it('normalizes answers, dropping unknown keys and values', () => {
    assert.deepEqual(
      normalizeAnswers({ trend: 'rising', traffic: 'flying', bogus: 'x', history: 'often' }),
      { trend: 'rising', history: 'often' },
    );
    assert.deepEqual(normalizeAnswers(null), {});
    assert.deepEqual(normalizeAnswers('rising'), {});
  });

  it('describes answers in question order', () => {
    assert.deepEqual(describeAnswers({ history: 'never', trend: 'falling' }), ['Water going down', 'First time flooding here']);
    assert.deepEqual(describeAnswers({}), []);
  });
});
