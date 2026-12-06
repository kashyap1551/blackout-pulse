// BP-01 smoke check: the only script in this round that calls IODA.
// Two real events calls (last 24 hours, last 7 days), at least 2 s apart, run through src/lib/events.js.
// Prints counts only. Raw answers go to local-data/bp01/ (gitignored).
//
//   npm run smoke            make the 2 calls (refuses if they were already made)
//   npm run smoke -- --again re-read the saved answers, no calls

import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eventsUrl, WINDOWS } from '../src/lib/ioda.js';
import { buildRows, signalName, isKnownSignal } from '../src/lib/events.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'local-data', 'bp01');
const LEDGER = path.join(OUT, 'calls.json');
const USER_AGENT = 'BlackoutPulse-BP01-smoke/0.1 (+https://github.com/kashyap1551/blackout-pulse)';
const ROUND_LIMIT = 5; // calls allowed in BP-01, the browser check included
const GAP_MS = 2100;
const TIMEOUT_MS = 60000;
const IODA_DEFAULT_LIMIT = 500; // events per answer when no limit is given (BP-00 saw it in requestParameters)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => access(p).then(() => true, () => false);

async function readLedger() {
  return (await exists(LEDGER)) ? JSON.parse(await readFile(LEDGER, 'utf8')) : [];
}

async function call(windowKey, ledger) {
  if (ledger.length >= ROUND_LIMIT) throw new Error(`Stopped: ${ROUND_LIMIT} calls already used in this round`);
  const url = eventsUrl(windowKey, Date.now() / 1000);
  const started = Date.now();
  const entry = { n: ledger.length + 1, by: 'smoke-ioda.mjs', window: windowKey, url, startedAt: new Date(started).toISOString() };
  ledger.push(entry);
  await writeFile(LEDGER, JSON.stringify(ledger, null, 1)); // counted even if it fails
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    Object.assign(entry, { status: res.status, ms: Date.now() - started, bytes: Buffer.byteLength(text) });
    await writeFile(path.join(OUT, `events-${windowKey}.json`), text);
    return res.ok;
  } catch (err) {
    Object.assign(entry, { failed: String(err), ms: Date.now() - started });
    return false;
  } finally {
    await writeFile(LEDGER, JSON.stringify(ledger, null, 1));
  }
}

function mapCodesFromSvg(svg) {
  return new Set([...svg.matchAll(/data-iso2="([A-Z]{2})"/g)].map((m) => m[1]));
}

async function summarise(windowKey, mapCodes, entry) {
  const body = JSON.parse(await readFile(path.join(OUT, `events-${windowKey}.json`), 'utf8'));
  const events = Array.isArray(body.data) ? body.data : [];
  const stated = Date.parse(body.metadata && body.metadata.responseTime);
  const answerTime = Math.floor((Number.isFinite(stated) ? stated : Date.now()) / 1000);
  const { rows, skipped } = buildRows(events, answerTime);

  const signals = {};
  for (const e of events) signals[e.datasource ?? '(none)'] = (signals[e.datasource ?? '(none)'] || 0) + 1;
  const statuses = [...new Set(events.map((e) => e.status))];

  console.log(`\n${WINDOWS[windowKey].label}: HTTP ${entry.status}, ${(entry.bytes / 1024).toFixed(1)} KB, ${(entry.ms / 1000).toFixed(1)} s`);
  console.log(`  events: ${events.length}${events.length >= IODA_DEFAULT_LIMIT ? ` (at IODA's default limit of ${IODA_DEFAULT_LIMIT}: the list may be cut off)` : ''}`);
  console.log(`  skipped events: no country ${skipped.noCountry}, no signal ${skipped.noSignal}, bad time ${skipped.badTime}`);
  console.log(`  countries: ${rows.length} (outage ${rows.filter((r) => r.state === 'outage').length}, one signal only ${rows.filter((r) => r.state === 'one-signal').length})`);
  console.log(`  ongoing countries: ${rows.filter((r) => r.ongoing).length} (outage ${rows.filter((r) => r.ongoing && r.state === 'outage').length})`);
  console.log(`  events per signal: ${Object.entries(signals).map(([s, n]) => `${s} (${isKnownSignal(s) ? signalName(s) : 'no plain name'}) ${n}`).join(', ')}`);
  console.log(`  event status values seen: ${statuses.join(', ')}`);
  const noShape = rows.filter((r) => !mapCodes.has(r.code)).map((r) => r.code);
  console.log(`  country codes with no map shape: ${noShape.join(', ') || 'none'}`);
  return { windowKey, events: events.length, rows: rows.length, noShape };
}

const again = process.argv.includes('--again');
await mkdir(OUT, { recursive: true });
const ledger = await readLedger();
const smokeDone = ledger.some((c) => c.by === 'smoke-ioda.mjs');

if (!again) {
  if (smokeDone) {
    console.error('The smoke calls were already made (local-data/bp01/calls.json). Use --again to re-read them.');
    process.exit(1);
  }
  let failures = 0;
  for (const [i, key] of ['24h', '7d'].entries()) {
    if (i > 0) await sleep(GAP_MS);
    const ok = await call(key, ledger);
    if (!ok) failures += 1;
    if (failures >= 2) break;
  }
  if (failures) console.log(`\n${failures} call(s) failed. See local-data/bp01/calls.json.`);
}

const svg = await readFile(path.join(ROOT, 'assets', 'world.svg'), 'utf8');
const mapCodes = mapCodesFromSvg(svg);
const finalLedger = await readLedger();
for (const key of ['24h', '7d']) {
  const entry = [...finalLedger].reverse().find((c) => c.by === 'smoke-ioda.mjs' && c.window === key);
  if (entry && entry.status === 200) await summarise(key, mapCodes, entry);
  else console.log(`\n${WINDOWS[key].label}: no answer (${entry ? entry.failed || `HTTP ${entry.status}` : 'not called'})`);
}
console.log(`\nIODA calls used in this round so far: ${finalLedger.length} of ${ROUND_LIMIT}`);
