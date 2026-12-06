import { describe, it, expect } from 'vitest';
import {
  DAY_S, median, waitBeforeNext, countryOfEvent, rankCountriesByEvents, pickOutageCountries,
  flattenSignals, seriesCoverage, valueAt, normalOptions, worldViewMinutes, corsAllows,
} from '../scripts/lib/day0.mjs';

describe('median', () => {
  it('ignores empty points', () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([null, undefined])).toBeNull();
  });
});

describe('waitBeforeNext', () => {
  it('keeps calls at least the gap apart', () => {
    expect(waitBeforeNext(null, 1000, 2000)).toBe(0);
    expect(waitBeforeNext(1000, 1500, 2000)).toBe(1500);
    expect(waitBeforeNext(1000, 5000, 2000)).toBe(0);
  });
});

describe('countries from events', () => {
  const events = [
    { location: 'country/IR', location_name: 'Iran', score: 100 },
    { location: 'country/IR', score: 50 },
    { location: 'country/US', score: 500 },
    { location: 'country/SD', score: 120 },
    { location: 'asn/3307', score: 9999 },
    { entity: { type: 'country', code: 'cu', name: 'Cuba' }, score: 10 },
    { location: 'country/LY' },
  ];

  it('reads both place formats and skips non-countries', () => {
    expect(countryOfEvent(events[0])).toBe('IR');
    expect(countryOfEvent(events[4])).toBeNull();
    expect(countryOfEvent(events[5])).toBe('CU');
    expect(countryOfEvent(null)).toBeNull();
  });

  it('ranks by summed score and counts events', () => {
    const ranked = rankCountriesByEvents(events);
    expect(ranked.map((r) => r.code)).toEqual(['US', 'IR', 'SD', 'CU', 'LY']);
    expect(ranked[1]).toMatchObject({ code: 'IR', events: 2, scoreSum: 150, name: 'Iran' });
    expect(ranked[4]).toMatchObject({ code: 'LY', events: 1, scoreSum: 0 });
  });

  it('leaves out the fixed countries when picking', () => {
    expect(pickOutageCountries(events, ['US', 'IN', 'DE'], 3).map((r) => r.code)).toEqual(['IR', 'SD', 'CU']);
  });
});

describe('signals', () => {
  const step = 3600;
  const from = 1_000_000;
  const hours = 35 * 24;
  // A steady 100 with one empty point, then the last hour drops to 40.
  const values = Array.from({ length: hours }, (_, i) => (i === 5 ? null : 100));
  values[hours - 1] = 40;
  const series = { datasource: 'bgp', from, step, values };

  it('flattens the nested answer', () => {
    expect(flattenSignals([[{ a: 1 }, { a: 2 }], [{ a: 3 }]])).toHaveLength(3);
    expect(flattenSignals(null)).toEqual([]);
  });

  it('reports coverage and gaps', () => {
    const cov = seriesCoverage(series);
    expect(cov.points).toBe(hours);
    expect(cov.emptyPoints).toBe(1);
    expect(cov.firstValueAt).toBe(from);
    expect(cov.lastValueAt).toBe(from + (hours - 1) * step);
    expect(cov.daysWithValues).toBeCloseTo((hours - 1) / 24, 5);
  });

  it('finds the value at a time', () => {
    expect(valueAt(series, from + 2 * step + 10)).toBe(100);
    expect(valueAt(series, from - 1)).toBeNull();
    expect(valueAt(series, from + 5 * step)).toBeNull();
  });

  it('computes both normal options against the latest point', () => {
    const n = normalOptions(series);
    expect(n.now).toBe(40);
    expect(n.optionA).toMatchObject({ normal: 100, weeksFound: 4, ratio: 0.4 });
    expect(n.optionB.normal).toBe(100);
    expect(n.optionB.ratio).toBe(0.4);
    expect(n.optionB.pointsUsed).toBe(7 * 24);
  });

  it('says so when history is too short for option A', () => {
    const short = { datasource: 'bgp', from, step, values: Array(10 * 24).fill(50) };
    expect(normalOptions(short).optionA.weeksFound).toBe(1);
  });

  it('returns null for an empty series', () => {
    expect(normalOptions({ datasource: 'bgp', from, step, values: [null, null] })).toBeNull();
  });
});

describe('line 3 helpers', () => {
  it('estimates a nightly world view', () => {
    expect(worldViewMinutes({ countries: 240, perCall: 1, callSeconds: 1, gapSeconds: 2, extraCalls: 1 }))
      .toEqual({ calls: 241, minutes: 241 * 3 / 60 });
    expect(worldViewMinutes({ countries: 240, perCall: 6, callSeconds: 3, gapSeconds: 2, extraCalls: 1 }).calls).toBe(41);
  });

  it('accepts only * or our own origin', () => {
    expect(corsAllows('*', 'https://a.example')).toBe(true);
    expect(corsAllows('https://a.example', 'https://a.example')).toBe(true);
    expect(corsAllows('https://b.example', 'https://a.example')).toBe(false);
    expect(corsAllows(null, 'https://a.example')).toBe(false);
  });
});

it('keeps DAY_S right', () => {
  expect(DAY_S).toBe(24 * 60 * 60);
});
