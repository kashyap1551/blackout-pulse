// Pure helpers for the IODA Day 0 test. No network here: scripts/day0-ioda.mjs makes the calls.

export const DAY_S = 86400;

export function median(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// How long to wait before the next call so that calls start at least gapMs after the previous one ended.
export function waitBeforeNext(lastEndMs, nowMs, gapMs) {
  if (lastEndMs === null) return 0;
  return Math.max(0, lastEndMs + gapMs - nowMs);
}

// IODA names an event's place as "country/IR" (ioda format) or as an entity object.
export function countryOfEvent(event) {
  if (!event || typeof event !== 'object') return null;
  if (typeof event.location === 'string') {
    const m = /^country\/([A-Z]{2})$/i.exec(event.location);
    if (m) return m[1].toUpperCase();
  }
  const entity = event.entity || event.location;
  if (entity && typeof entity === 'object' && entity.type === 'country' && entity.code) {
    return String(entity.code).toUpperCase();
  }
  return null;
}

// Sum of event scores per country, highest first. Events without a score count as 0 but are still counted.
export function rankCountriesByEvents(events) {
  const byCountry = new Map();
  for (const e of events) {
    const code = countryOfEvent(e);
    if (!code) continue;
    const row = byCountry.get(code) || { code, events: 0, scoreSum: 0, name: null };
    row.events += 1;
    if (typeof e.score === 'number' && Number.isFinite(e.score)) row.scoreSum += e.score;
    if (!row.name) row.name = e.location_name || (e.entity && e.entity.name) || null;
    byCountry.set(code, row);
  }
  return [...byCountry.values()].sort((a, b) => b.scoreSum - a.scoreSum || b.events - a.events || a.code.localeCompare(b.code));
}

export function pickOutageCountries(events, exclude, n) {
  const skip = new Set(exclude.map((c) => c.toUpperCase()));
  return rankCountriesByEvents(events).filter((r) => !skip.has(r.code)).slice(0, n);
}

// The signals answer is a list (one per entity) of lists (one per data source). Flatten it.
export function flattenSignals(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap((x) => (Array.isArray(x) ? x : [x])).filter((s) => s && typeof s === 'object');
}

export function trimSeries(s) {
  return {
    entityType: s.entityType ?? null,
    entityCode: s.entityCode ?? null,
    entityName: s.entityName ?? null,
    datasource: s.datasource ?? null,
    subtype: s.subtype ?? null,
    from: s.from ?? null,
    until: s.until ?? null,
    step: s.step ?? null,
    nativeStep: s.nativeStep ?? null,
    values: Array.isArray(s.values) ? s.values : [],
  };
}

// What time span a series covers and how many of its points are empty.
export function seriesCoverage(s) {
  const values = Array.isArray(s.values) ? s.values : [];
  const empty = values.filter((v) => v === null || v === undefined).length;
  const firstIndex = values.findIndex((v) => v !== null && v !== undefined);
  let lastIndex = -1;
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (values[i] !== null && values[i] !== undefined) { lastIndex = i; break; }
  }
  const at = (i) => (i < 0 || !s.step ? null : s.from + i * s.step);
  const first = at(firstIndex);
  const last = at(lastIndex);
  return {
    datasource: s.datasource,
    step: s.step,
    nativeStep: s.nativeStep ?? null,
    points: values.length,
    emptyPoints: empty,
    emptyShare: values.length ? empty / values.length : null,
    firstValueAt: first,
    lastValueAt: last,
    daysWithValues: first !== null && last !== null ? (last - first) / DAY_S : 0,
  };
}

// Value at time t (Unix s): the point whose bucket holds t, or null.
export function valueAt(s, t) {
  if (!s.step) return null;
  const i = Math.floor((t - s.from) / s.step);
  if (i < 0 || i >= s.values.length) return null;
  const v = s.values[i];
  return typeof v === 'number' ? v : null;
}

// Two candidate "normal" rules, applied to the latest point that has a value.
// A: same time of week over the previous 4 weeks (median of 4 values).
// B: median of every point in the previous 7 days.
export function normalOptions(s) {
  const cov = seriesCoverage(s);
  if (cov.lastValueAt === null) return null;
  const t = cov.lastValueAt;
  const now = valueAt(s, t);
  const weekly = [1, 2, 3, 4].map((w) => valueAt(s, t - w * 7 * DAY_S));
  const sameTimeOfWeek = median(weekly);
  const window = [];
  for (let x = t - 7 * DAY_S; x < t; x += s.step) window.push(valueAt(s, x));
  const rolling = median(window);
  const ratio = (base) => (base ? now / base : null);
  return {
    datasource: s.datasource,
    at: t,
    now,
    optionA: { normal: sameTimeOfWeek, weeksFound: weekly.filter((v) => v !== null).length, ratio: ratio(sameTimeOfWeek) },
    optionB: { normal: rolling, pointsUsed: window.filter((v) => v !== null).length, ratio: ratio(rolling) },
  };
}

// Line 3(b): minutes a nightly job needs for a world view.
export function worldViewMinutes({ countries, perCall, callSeconds, gapSeconds, extraCalls }) {
  const calls = extraCalls + Math.ceil(countries / perCall);
  return { calls, minutes: (calls * (callSeconds + gapSeconds)) / 60 };
}

export function corsAllows(headerValue, origin) {
  if (!headerValue) return false;
  const v = headerValue.trim();
  return v === '*' || v === origin;
}
