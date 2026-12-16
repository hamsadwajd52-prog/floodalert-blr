/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { assessRisk, levelForScore, riskRank, scenarioRain, summarizeRain } from './risk.ts';

describe('summarizeRain', () => {
  const series = [1, 2, 3, 4, 5, 6, 7, 8];

  it('splits rain into the past 3 h (including now) and the next 3 h', () => {
    assert.deepEqual(summarizeRain(series, 3), { past: 2 + 3 + 4, next: 5 + 6 + 7, peak: 7 });
  });

  it('clips windows at the edges of the series', () => {
    assert.deepEqual(summarizeRain(series, 0), { past: 1, next: 2 + 3 + 4, peak: 4 });
    assert.deepEqual(summarizeRain(series, 7), { past: 6 + 7 + 8, next: 0, peak: 8 });
  });

  it('treats null, negative and NaN values as no rain', () => {
    assert.deepEqual(summarizeRain([null, -1, Number.NaN, 2], 3), { past: 2, next: 0, peak: 2 });
  });

  it('avoids floating-point noise', () => {
    assert.equal(summarizeRain([0.1, 0.2], 1).past, 0.3);
  });
});

describe('levelForScore', () => {
  it('maps scores to levels at the documented thresholds', () => {
    assert.equal(levelForScore(0), 'low');
    assert.equal(levelForScore(9.9), 'low');
    assert.equal(levelForScore(10), 'moderate');
    assert.equal(levelForScore(25), 'high');
    assert.equal(levelForScore(50), 'severe');
  });
});

describe('assessRisk', () => {
  it('is low when it is dry', () => {
    assert.deepEqual(assessRisk({ past: 0, next: 0, peak: 0 }, 3), {
      level: 'low',
      score: 0,
      burst: false,
    });
  });

  it('rates the same rain as riskier at more vulnerable spots', () => {
    const rain = { past: 10, next: 10, peak: 5 };
    assert.equal(assessRisk(rain, 1).level, 'moderate'); // 14
    assert.equal(assessRisk(rain, 2).level, 'moderate'); // 20
    assert.equal(assessRisk(rain, 3).level, 'high'); // 28
  });

  it('bumps the level up one step for an intense single-hour burst', () => {
    const result = assessRisk({ past: 30, next: 0, peak: 30 }, 2);
    assert.equal(result.score, 30);
    assert.equal(result.level, 'severe');
    assert.equal(result.burst, true);
  });

  it('does not report a burst when the level is already severe', () => {
    assert.deepEqual(assessRisk({ past: 60, next: 0, peak: 30 }, 2), {
      level: 'severe',
      score: 60,
      burst: false,
    });
  });
});

describe('scenarioRain', () => {
  it('models steady rain that has just fallen', () => {
    assert.deepEqual(scenarioRain(20, 2), { past: 40, next: 0, peak: 20 });
  });

  it('only counts the last 3 hours', () => {
    assert.deepEqual(scenarioRain(10, 5), { past: 30, next: 0, peak: 10 });
  });

  it('is dry for zero hours', () => {
    assert.deepEqual(scenarioRain(50, 0), { past: 0, next: 0, peak: 0 });
  });
});

describe('riskRank', () => {
  it('orders levels from least to most severe', () => {
    assert.ok(riskRank('low') < riskRank('moderate'));
    assert.ok(riskRank('moderate') < riskRank('high'));
    assert.ok(riskRank('high') < riskRank('severe'));
  });
});
