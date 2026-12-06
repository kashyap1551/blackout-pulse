// BP-03 Part A: does a 60-day lookback (extendWindow) close IODA's 14-day blind spot?
// The only script in this round that calls IODA: 3 calls, at least 2 s apart. Raw answers go to
// local-data/bp03/ (gitignored); every call is logged in local-data/bp03/calls.json.
// Then it compares the answers offline and prints counts only (plus the old events line 3 must list).
//
//   node scripts/check-lookback.mjs            make the 3 calls (refuses if they were already made)
//   node scripts/check-lookback.mjs --again    re-read the saved answers, no calls

import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'local-data', 'bp03');
const LEDGER = path.join(OUT, 'calls.json');
const API = 'https://api.ioda.inetintel.cc.gatech.edu/v2/outages/events';
const USER_AGENT = 'BlackoutPulse-BP03-lookback/0.1 (+https://github.com/kashyap1551/blackout-pulse)';
const ROUND_LIMIT = 5;
const GAP_MS = 2100;
const TIMEOUT_MS = 60000;
const DAY = 86400;
const LOOKBACK = 5184000; // 60 days
const DEFAULT_LOOKBACK = 1209600; // IODA's default, 14 days

const CALLS = [
  { name: 'call1-24h-default', span: DAY, extendWindow: null },
  { name: 'call2-24h-60d', span: DAY, extendWindow: LOOKBACK },
  { name: 'call3-7d-60d', span: 7 * DAY, extendWindow: LOOKBACK },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => access(p).then(() => true, () => false);
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

async function readLedger() {
  return (await exists(LEDGER)) ? JSON.parse(await readFile(LEDGER, 'utf8')) : [];
}

async function makeCalls() {
  const ledger = await readLedger();
  if (ledger.some((c) => c.by === 'check-lookback.mjs')) {
    console.error('The lookback calls were already made (local-data/bp03/calls.json). Use --again.');
    process.exit(1);
  }
  let failures = 0;
  for (const [i, c] of CALLS.entries()) {
    if (ledger.length >= ROUND_LIMIT) throw new Error(`Stopped: ${ROUND_LIMIT} calls used in this round`);
    if (i > 0) await sleep(GAP_MS);
    const until = Math.floor(Date.now() / 1000);
    const url = `${API}?entityType=country&from=${until - c.span}&until=${until}${c.extendWindow ? `&extendWindow=${c.extendWindow}` : ''}`;
    const started = Date.now();
    const entry = { n: ledger.length + 1, by: 'check-lookback.mjs', name: c.name, url, startedAt: new Date(started).toISOString() };
    ledger.push(entry);
    await writeFile(LEDGER, JSON.stringify(ledger, null, 1)); // counted even if it fails
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const text = await res.text();
      Object.assign(entry, { status: res.status, ms: Date.now() - started, bytes: Buffer.byteLength(text) });
      await writeFile(path.join(OUT, `${c.name}.json`), text);
      if (!res.ok) failures += 1;
    } catch (err) {
      Object.assign(entry, { failed: String(err), ms: Date.now() - started });
      failures += 1;
    }
    await writeFile(LEDGER, JSON.stringify(ledger, null, 1));
    console.log(`#${entry.n} ${c.name}: ${entry.status ? `HTTP ${entry.status}` : entry.failed}, ${entry.bytes ?? 0} bytes, ${(entry.ms / 1000).toFixed(1)} s`);
    if (failures >= 2) {
      console.error('Two calls failed: stopping, as the round says.');
      break;
    }
  }
}

// ---------- offline comparison ----------

function events(answer) {
  return (Array.isArray(answer.data) ? answer.data : [])
    .map((e) => {
      const m = /^country\/([A-Za-z]{2})$/.exec(e.location || '');
      return m && e.datasource ? { country: m[1].toUpperCase(), signal: e.datasource, start: Number(e.start), end: Number(e.start) + Number(e.duration) } : null;
    })
    .filter(Boolean);
}
const pairKey = (e) => `${e.country}|${e.signal}`;
const fullKey = (e) => `${e.country}|${e.signal}|${e.start}`;
const overlaps = (a, b) => a.start < b.end && b.start < a.end;

async function load(name) {
  const p = path.join(OUT, `${name}.json`);
  return (await exists(p)) ? JSON.parse(await readFile(p, 'utf8')) : null;
}

async function compare() {
  const ledger = await readLedger();
  const entry = (name) => ledger.find((c) => c.name === name) || {};
  const [a1, a2, a3] = await Promise.all(CALLS.map((c) => load(c.name)));
  const result = {};

  // Line 1
  const ew = (a) => (a && a.requestParameters ? Number(a.requestParameters.extendWindow) : null);
  result.line1 = {
    call2: { status: entry('call2-24h-60d').status, extendWindow: ew(a2) },
    call3: { status: entry('call3-7d-60d').status, extendWindow: ew(a3) },
    call1DefaultExtendWindow: ew(a1),
  };
  result.line1.pass = [result.line1.call2, result.line1.call3].every((x) => x.status === 200 && x.extendWindow === LOOKBACK);
  if (!a1 || !a2 || !a3) {
    console.log(JSON.stringify(result, null, 1));
    console.log('An answer is missing: the other lines cannot be checked.');
    return;
  }
  const e1 = events(a1);
  const e2 = events(a2);
  const e3 = events(a3);
  result.counts = { call1Events: e1.length, call2Events: e2.length, call3Events: e3.length };

  // Line 2
  const pairs2 = new Set(e2.map(pairKey));
  const lostPairs = [...new Set(e1.map(pairKey))].filter((k) => !pairs2.has(k));
  let matched = 0;
  const unmatched = [];
  const laterStart = [];
  let sameStart = 0;
  let earlierStart = 0;
  for (const x of e1) {
    const m = e2.filter((y) => y.country === x.country && y.signal === x.signal && overlaps(x, y));
    if (!m.length) { unmatched.push(fullKey(x)); continue; }
    matched += 1;
    const best = Math.min(...m.map((y) => y.start));
    if (best > x.start) laterStart.push(`${fullKey(x)} -> ${best}`);
    else if (best === x.start) sameStart += 1;
    else earlierStart += 1;
  }
  result.line2 = { pairsInCall1: new Set(e1.map(pairKey)).size, lostPairs, eventsMatched: matched, unmatchedEvents: unmatched, sameStart, earlierStart, laterStart };
  result.line2.pass = lostPairs.length === 0 && unmatched.length === 0 && laterStart.length === 0;

  // The events whose start moved earlier, for the report
  result.line2.movedEarlier = e1.flatMap((x) => {
    const m = e2.filter((y) => y.country === x.country && y.signal === x.signal && overlaps(x, y));
    const best = m.length ? Math.min(...m.map((y) => y.start)) : null;
    return best !== null && best < x.start ? [`${x.country} ${x.signal}: ${iso(x.start)} -> ${iso(best)}`] : [];
  });

  // Line 3
  const from2 = Number(a2.requestParameters.from);
  const old = e2.filter((e) => e.start < from2 - DEFAULT_LOOKBACK);
  const keys1 = new Set(e1.map(fullKey));
  result.line3 = {
    windowFrom: iso(from2),
    olderThan: iso(from2 - DEFAULT_LOOKBACK),
    oldEvents: old.map((e) => ({ country: e.country, signal: e.signal, start: iso(e.start), stillRunning: e.end >= Number(a2.requestParameters.until) - 1800, inBaseline: keys1.has(fullKey(e)) })),
  };

  // Line 4
  const until3 = Number(a3.requestParameters.until);
  const filtered = e3.filter((e) => e.start < until3 && e.end > until3 - DAY);
  const k2 = new Set(e2.map(fullKey));
  const k3 = new Set(filtered.map(fullKey));
  const d2 = new Map(e2.map((e) => [fullKey(e), e.end - e.start]));
  const durationDiffs = filtered.filter((e) => k2.has(fullKey(e)) && d2.get(fullKey(e)) !== e.end - e.start).map((e) => Math.abs(d2.get(fullKey(e)) - (e.end - e.start)));
  result.line4 = {
    filteredCall3: k3.size,
    call2: k2.size,
    onlyInFilteredCall3: [...k3].filter((k) => !k2.has(k)),
    onlyInCall2: [...k2].filter((k) => !k3.has(k)),
    durationsDiffering: durationDiffs.length,
    maxDurationDiffSeconds: durationDiffs.length ? Math.max(...durationDiffs) : 0,
    untilGapSeconds: until3 - Number(a2.requestParameters.until),
  };
  result.line4.pass = result.line4.onlyInFilteredCall3.length === 0 && result.line4.onlyInCall2.length === 0;

  // Line 5
  const c3 = entry('call3-7d-60d');
  result.line5 = { seconds: c3.ms / 1000, kilobytes: +(c3.bytes / 1024).toFixed(1), events: e3.length, limitInAnswer: a3.requestParameters.limit };
  result.line5.pass = c3.ms < 15000 && c3.bytes < 300 * 1024 && e3.length < 500;

  result.sizes = ledger.filter((c) => c.by === 'check-lookback.mjs').map((c) => ({ n: c.n, name: c.name, status: c.status ?? c.failed, kb: +((c.bytes || 0) / 1024).toFixed(1), s: +(c.ms / 1000).toFixed(1) }));
  result.callsUsedInRound = ledger.length;
  await writeFile(path.join(OUT, 'comparison.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
}

await mkdir(OUT, { recursive: true });
if (!process.argv.includes('--again')) await makeCalls();
await compare();
