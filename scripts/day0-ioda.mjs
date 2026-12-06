// BP-00 Day 0 test of IODA's public API. This is the only script in this round that calls the network.
//
//   node scripts/day0-ioda.mjs            make the calls (refuses if local-data/day0/calls.json exists)
//   node scripts/day0-ioda.mjs --force    make them again (each run counts towards the round's 60-call limit)
//   node scripts/day0-ioda.mjs --analyse  no calls: re-read local-data/day0/ and print the summary again
//
// Rules from docs/rounds/BP-00.md: at most 60 calls, at least 2 s apart, a user agent naming
// Blackout Pulse and the repository. Trimmed answers are saved to local-data/day0/ (gitignored).

import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DAY_S, median, waitBeforeNext, countryOfEvent, rankCountriesByEvents, pickOutageCountries,
  flattenSignals, trimSeries, seriesCoverage, normalOptions, worldViewMinutes, corsAllows,
} from './lib/day0.mjs';

const BASE = 'https://api.ioda.inetintel.cc.gatech.edu/v2';
const USER_AGENT = 'BlackoutPulse-Day0/0.1 (+https://github.com/kashyap1551/blackout-pulse)';
const ORIGIN = 'https://kashyap1551.github.io'; // where the page would live; tests the CORS answer
const MAX_CALLS = 60;
const GAP_MS = 2100; // a little over the 2 s the round asks for
const TIMEOUT_MS = 90000;
const FIXED = ['US', 'IN', 'DE'];
const SIGNAL_SOURCES = ['bgp', 'ping-slash24', 'merit-nt'];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'local-data', 'day0');

const calls = [];
let lastEnd = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(name, pathAndQuery) {
  if (calls.length >= MAX_CALLS) throw new Error(`Stopped: the ${MAX_CALLS}-call limit is reached`);
  await sleep(waitBeforeNext(lastEnd, Date.now(), GAP_MS));
  const url = BASE + pathAndQuery;
  const started = Date.now();
  const record = { n: calls.length + 1, name, url, startedAt: new Date(started).toISOString() };
  calls.push(record);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Origin: ORIGIN, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    const ms = Date.now() - started;
    const h = (k) => res.headers.get(k);
    Object.assign(record, {
      status: res.status,
      ms,
      bytes: Buffer.byteLength(text),
      headers: {
        'access-control-allow-origin': h('access-control-allow-origin'),
        'access-control-allow-methods': h('access-control-allow-methods'),
        'cache-control': h('cache-control'),
        'content-type': h('content-type'),
        'content-encoding': h('content-encoding'),
        'content-length': h('content-length'),
        ratelimit: [...res.headers.keys()].filter((k) => /rate|retry-after/i.test(k)).map((k) => `${k}: ${h(k)}`),
      },
    });
    let json = null;
    try { json = JSON.parse(text); } catch { record.parseError = text.slice(0, 300); }
    if (json) {
      record.copyright = json.copyright ?? null;
      record.error = json.error ?? null;
      record.dataKind = Array.isArray(json.data) ? `array(${json.data.length})` : typeof json.data;
    }
    console.log(`#${record.n} ${name}: HTTP ${res.status}, ${record.bytes} bytes, ${ms} ms, ACAO=${record.headers['access-control-allow-origin']}`);
    return json;
  } catch (err) {
    record.ms = Date.now() - started;
    record.failed = String(err);
    console.log(`#${record.n} ${name}: failed (${err})`);
    return null;
  } finally {
    lastEnd = Date.now();
  }
}

async function save(name, value) {
  await writeFile(path.join(OUT, name), JSON.stringify(value, null, 1));
}

async function load(name) {
  return JSON.parse(await readFile(path.join(OUT, name), 'utf8'));
}

function trimEvent(e) {
  const out = {};
  for (const k of ['location', 'location_name', 'start', 'duration', 'uncertainty', 'status', 'fraction', 'score', 'datasource', 'method', 'overlap']) {
    if (k in e) out[k] = e[k];
  }
  out.country = countryOfEvent(e);
  return out;
}

async function makeCalls() {
  await mkdir(OUT, { recursive: true });
  const until = Math.floor(Date.now() / 1000);
  const week = until - 7 * DAY_S;
  const fiveWeeks = until - 35 * DAY_S;
  const meta = { ranAt: new Date().toISOString(), until, userAgent: USER_AGENT, origin: ORIGIN };

  const events = await call('events, countries, 7 days', `/outages/events?entityType=country&from=${week}&until=${until}`);
  const eventList = Array.isArray(events?.data) ? events.data : [];
  await save('events.json', { envelope: envelopeOf(events), sampleRaw: eventList.slice(0, 2), events: eventList.map(trimEvent) });

  const alerts = await call('alerts, countries, 7 days', `/outages/alerts?entityType=country&from=${week}&until=${until}`);
  const alertList = Array.isArray(alerts?.data) ? alerts.data : [];
  await save('alerts.json', { envelope: envelopeOf(alerts), count: alertList.length, sampleRaw: alertList.slice(0, 3), datasources: countBy(alertList, (a) => a.datasource) });

  const summary = await call('summary, countries, 7 days', `/outages/summary?entityType=country&from=${week}&until=${until}`);
  const summaryList = Array.isArray(summary?.data) ? summary.data : [];
  await save('summary.json', { envelope: envelopeOf(summary), count: summaryList.length, sampleRaw: summaryList.slice(0, 2), rows: summaryList.map((r) => ({ code: r.entity?.code, name: r.entity?.name, scores: r.scores, eventCount: r.event_cnt })) });

  const entities = await call('country list', '/entities/query?entityType=country');
  const entityList = Array.isArray(entities?.data) ? entities.data : [];
  await save('countries.json', { envelope: envelopeOf(entities), count: entityList.length, codes: entityList.map((e) => e.code) });

  const picked = pickOutageCountries(eventList, FIXED, 3);
  const countries = [...picked.map((p) => p.code), ...FIXED];
  meta.picked = picked;
  meta.countries = countries;
  console.log('Countries:', countries.join(', '), '(picked by summed event score:', picked.map((p) => `${p.code} ${p.scoreSum.toFixed(0)}`).join(', '), ')');

  for (const code of countries) {
    const json = await call(`signals ${code}, 35 days`, `/signals/raw/country/${code}?from=${fiveWeeks}&until=${until}`);
    await save(`signals-${code}.json`, { envelope: envelopeOf(json), series: flattenSignals(json?.data).map(trimSeries) });
  }

  const grouped = await call('signals, 6 countries in one call, 35 days', `/signals/raw/country/${countries.join(',')}?from=${fiveWeeks}&until=${until}`);
  const groupedSeries = flattenSignals(grouped?.data).map(trimSeries);
  await save('signals-grouped.json', { envelope: envelopeOf(grouped), entities: [...new Set(groupedSeries.map((s) => s.entityCode))], series: groupedSeries.map(({ values, ...rest }) => ({ ...rest, points: values.length })) });

  const long = await call('signals DE, 90 days', `/signals/raw/country/DE?from=${until - 90 * DAY_S}&until=${until}`);
  await save('signals-DE-90d.json', { envelope: envelopeOf(long), series: flattenSignals(long?.data).map(trimSeries).map(({ values, ...rest }) => ({ ...rest, coverage: seriesCoverage({ ...rest, values }) })) });

  await save('meta.json', meta);
}

function envelopeOf(json) {
  if (!json) return null;
  const { data, ...rest } = json;
  return { ...rest, dataLength: Array.isArray(data) ? data.length : null };
}

function countBy(list, key) {
  const out = {};
  for (const x of list) { const k = key(x) ?? 'unknown'; out[k] = (out[k] || 0) + 1; }
  return out;
}

async function analyse() {
  const meta = await load('meta.json');
  const callLog = await load('calls.json');
  const events = await load('events.json');
  const countriesFile = await load('countries.json');
  const result = { meta, calls: callLog.length, perCountry: {}, lines: {} };

  // Line 1
  const ev = events.events;
  const call1 = callLog[0];
  result.lines[1] = {
    status: call1.status, bytes: call1.bytes, ms: call1.ms,
    events: ev.length,
    countriesWithEvents: rankCountriesByEvents(ev).length,
    withStartAndDuration: ev.filter((e) => typeof e.start === 'number' && typeof e.duration === 'number').length,
    topCountries: rankCountriesByEvents(ev).slice(0, 10),
  };

  // Line 2 and the "normal" options
  const fiveWeeksAgo = meta.until - 35 * DAY_S;
  const fourWeeksAgo = meta.until - 28 * DAY_S;
  for (const code of meta.countries) {
    const file = await load(`signals-${code}.json`);
    const rows = {};
    for (const s of file.series) {
      if (!SIGNAL_SOURCES.includes(s.datasource)) continue;
      const cov = seriesCoverage(s);
      rows[s.datasource] = { ...cov, reaches4Weeks: cov.firstValueAt !== null && cov.firstValueAt <= fourWeeksAgo, normal: normalOptions(s) };
    }
    result.perCountry[code] = { askedFrom: fiveWeeksAgo, sources: rows, otherSources: file.series.map((s) => s.datasource).filter((d) => !SIGNAL_SOURCES.includes(d)) };
  }

  // Line 3
  const dataCalls = callLog.filter((c) => typeof c.status === 'number');
  const signalCalls = callLog.filter((c) => /^signals [A-Z]{2}, 35 days$/.test(c.name) && c.status === 200);
  const grouped = await load('signals-grouped.json');
  const medianSignalSec = median(signalCalls.map((c) => c.ms)) / 1000;
  const groupedCall = callLog.find((c) => c.name.startsWith('signals, 6 countries'));
  result.lines[3] = {
    cors: dataCalls.map((c) => ({ n: c.n, acao: c.headers['access-control-allow-origin'] })),
    browserOk: dataCalls.length > 0 && dataCalls.every((c) => corsAllows(c.headers['access-control-allow-origin'], meta.origin)),
    // The same check on the answers that worked (an error page from a proxy may carry no CORS header)
    browserOkOnSuccess: dataCalls.filter((c) => c.status === 200).every((c) => corsAllows(c.headers['access-control-allow-origin'], meta.origin)),
    rateLimitHeaders: [...new Set(dataCalls.flatMap((c) => c.headers.ratelimit))],
    countries: countriesFile.count,
    medianSignalSec,
    groupedEntities: grouped.entities,
    groupedSec: groupedCall?.ms / 1000,
    oneByOne: worldViewMinutes({ countries: countriesFile.count, perCall: 1, callSeconds: medianSignalSec, gapSeconds: 2, extraCalls: 1 }),
  };

  // Line 4
  result.lines[4] = { copyright: [...new Set(callLog.map((c) => c.copyright).filter(Boolean))] };

  // Sizes and times
  result.callTable = callLog.map((c) => ({ n: c.n, name: c.name, status: c.status ?? c.failed, bytes: c.bytes, ms: c.ms }));
  result.long = await load('signals-DE-90d.json');
  result.long = result.long.series.map((s) => s.coverage).filter((c) => SIGNAL_SOURCES.includes(c.datasource));

  await save('summary-analysis.json', result);
  console.log(JSON.stringify(result, null, 1));
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

const args = new Set(process.argv.slice(2));
if (!args.has('--analyse')) {
  if ((await exists(path.join(OUT, 'calls.json'))) && !args.has('--force')) {
    console.error('local-data/day0/calls.json exists: the calls were already made. Use --analyse, or --force to call again.');
    process.exit(1);
  }
  try {
    await makeCalls();
  } finally {
    await mkdir(OUT, { recursive: true });
    await save('calls.json', calls); // kept even if a step fails, so every call is counted
    console.log(`Calls made: ${calls.length}`);
  }
}
await analyse();
