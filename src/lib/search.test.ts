/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { geocoderQuery, matchSpots, nearest, normalizeQuery, withinCity } from './search.ts';

const spots = [
  { name: 'Silk Board Junction', area: 'BTM / HSR' },
  { name: 'HSR Layout (Agara side)', area: 'HSR Layout' },
  { name: 'Hebbal Flyover Junction', area: 'Hebbal' },
  { name: 'Kendriya Vihar', area: 'Yelahanka' },
];

describe('normalizeQuery', () => {
  it('lower-cases and strips punctuation', () => {
    assert.equal(normalizeQuery('  Silk-Board,  JN! '), 'silk board jn');
  });
});

describe('matchSpots', () => {
  it('returns nothing for an empty query', () => {
    assert.deepEqual(matchSpots('   ', spots), []);
  });

  it('matches by name or area, ignoring case', () => {
    assert.deepEqual(
      matchSpots('yelahanka', spots).map((s) => s.name),
      ['Kendriya Vihar'],
    );
  });

  it('puts name prefixes before area matches', () => {
    assert.deepEqual(
      matchSpots('hsr', spots).map((s) => s.name),
      ['HSR Layout (Agara side)', 'Silk Board Junction'],
    );
  });

  it('requires every word to match', () => {
    assert.deepEqual(matchSpots('silk hebbal', spots), []);
    assert.equal(matchSpots('flyover hebbal', spots).length, 1);
  });

  it('respects the limit', () => {
    assert.equal(matchSpots('junction', spots, 1).length, 1);
  });
});

describe('nearest', () => {
  const silkBoard = { latitude: 12.9177, longitude: 77.6238 };
  const items = [
    { id: 'far', latitude: 13.088, longitude: 77.585 }, // Yelahanka, ~19 km
    { id: 'near', latitude: 12.922, longitude: 77.646 }, // HSR, ~2.5 km
    { id: 'here', latitude: 12.918, longitude: 77.61 }, // BTM, ~1.5 km
  ];

  it('returns items within the radius, nearest first', () => {
    assert.deepEqual(
      nearest(silkBoard, items, 3).map((n) => n.item.id),
      ['here', 'near'],
    );
  });

  it('respects the limit', () => {
    assert.deepEqual(
      nearest(silkBoard, items, 50, 1).map((n) => n.item.id),
      ['here'],
    );
  });
});

describe('withinCity', () => {
  it('accepts Bengaluru and rejects Mysuru', () => {
    assert.equal(withinCity({ latitude: 13.088, longitude: 77.585 }), true);
    assert.equal(withinCity({ latitude: 12.2958, longitude: 76.6394 }), false);
  });
});

describe('geocoderQuery', () => {
  it('adds the city when missing', () => {
    assert.equal(geocoderQuery(' Koramangala '), 'Koramangala, Bengaluru, Karnataka, India');
  });

  it('leaves queries that already name the city', () => {
    assert.equal(geocoderQuery('Manyata Tech Park, Bangalore'), 'Manyata Tech Park, Bangalore');
  });
});
