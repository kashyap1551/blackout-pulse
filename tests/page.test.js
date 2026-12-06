import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER_TIME, HOUR, ev } from './fixtures.js';
import { buildRows, countryState, isOngoing, mapStates } from '../src/lib/events.js';
import { buildView, renderList, renderDetail, renderDetailNothing, renderMessage, MESSAGES } from '../src/lib/render.js';
import { formatTime } from '../src/lib/time.js';
import { loadEvents } from '../src/lib/ioda.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TZ = 'Europe/Berlin';

function rowFor(events, code) {
  return buildRows(events, ANSWER_TIME).rows.find((r) => r.code === code);
}

describe('the two-signal rule', () => {
  // Test 1
  it('two different signals that overlap in time make an outage', () => {
    const events = [ev('IR', 'bgp', -5, 3), ev('IR', 'ping-slash24', -4, 3)];
    expect(rowFor(events, 'IR').state).toBe('outage');
  });

  // Test 2
  it('two signals that do not overlap in time are one signal only', () => {
    const events = [ev('IR', 'bgp', -10, 2), ev('IR', 'ping-slash24', -5, 2)];
    expect(rowFor(events, 'IR').state).toBe('one-signal');
  });

  it('signals that only touch end to start do not overlap', () => {
    const events = [ev('IR', 'bgp', -10, 2), ev('IR', 'ping-slash24', -8, 2)];
    expect(rowFor(events, 'IR').state).toBe('one-signal');
  });

  // Test 3
  it('telescope-only never marks an outage', () => {
    const events = [
      ev('NL', 'merit-nt', -336, 336),
      ev('NL', 'merit-nt', -20, 5),
      ev('NL', 'merit-nt', -3, 3),
    ];
    expect(rowFor(events, 'NL').state).toBe('one-signal');
    expect(mapStates(buildRows(events, ANSWER_TIME).rows)).toEqual({ NL: 'one-signal' });
  });

  // Test 4
  it('two events from the same signal still count as one signal', () => {
    const events = [ev('SD', 'bgp', -6, 4), ev('SD', 'bgp', -5, 4)];
    const row = rowFor(events, 'SD');
    expect(row.state).toBe('one-signal');
    expect(row.signals).toEqual(['bgp']);
    expect(countryState(row.events)).toBe('one-signal');
  });
});

describe('ongoing', () => {
  // Test 5
  it('is ongoing when the end is within 30 minutes of the answer time', () => {
    expect(isOngoing(ANSWER_TIME - 29 * 60, ANSWER_TIME)).toBe(true);
    expect(isOngoing(ANSWER_TIME - 30 * 60, ANSWER_TIME)).toBe(true);
    expect(isOngoing(ANSWER_TIME - 2 * HOUR, ANSWER_TIME)).toBe(false);
    const rows = buildRows([ev('CU', 'bgp', -3, 2.75), ev('LY', 'bgp', -5, 3)], ANSWER_TIME).rows;
    expect(rows.find((r) => r.code === 'CU').ongoing).toBe(true); // ended 15 minutes before the answer
    expect(rows.find((r) => r.code === 'LY').ongoing).toBe(false); // ended 2 hours before
  });
});

describe('outage times', () => {
  it('an outage row runs only while two signals agree, and is ongoing only if they still do', () => {
    // Routing down from -50 h and still down; probing down from -48 h to -46 h.
    const events = [ev('ML', 'bgp', -50, 50), ev('ML', 'ping-slash24', -48, 2)];
    const row = rowFor(events, 'ML');
    expect(row.state).toBe('outage');
    expect(row.start).toBe(ANSWER_TIME - 48 * HOUR);
    expect(row.end).toBe(ANSWER_TIME - 46 * HOUR);
    expect(row.ongoing).toBe(false);
    expect(row.events.find((e) => e.signal === 'bgp').ongoing).toBe(true); // shown per signal in the detail panel
  });

  it('an outage row is ongoing while two signals still agree', () => {
    const row = rowFor([ev('PF', 'bgp', -5, 5), ev('PF', 'ping-slash24', -3, 3)], 'PF');
    expect(row.state).toBe('outage');
    expect(row.ongoing).toBe(true);
  });
});

describe('the list', () => {
  // Test 6
  it('is sorted by start time, newest first, never by score', () => {
    const events = [
      ev('AA', 'bgp', -30, 1, { score: 10 }),
      ev('BB', 'bgp', -2, 1, { score: 1 }),
      ev('CC', 'bgp', -10, 1, { score: 99999999 }),
    ];
    expect(buildRows(events, ANSWER_TIME).rows.map((r) => r.code)).toEqual(['BB', 'CC', 'AA']);
  });

  // Test 9
  it('a country with no map shape still appears in the list', () => {
    const events = [ev('SG', 'bgp', -3, 3, { name: 'Singapore' }), ev('DE', 'bgp', -2, 1, { name: 'Germany' })];
    const view = buildView({
      outcome: 'ok', events, answerTime: ANSWER_TIME, checkedAt: ANSWER_TIME, timeZone: TZ,
      mapCodes: new Set(['DE']),
    });
    expect(view.listHtml).toContain('Singapore');
    expect(view.listHtml).toContain('Germany');
    expect(view.noShape).toEqual(['SG']);
  });
});

describe('what the page never shows', () => {
  const events = [
    ev('IR', 'bgp', -5, 5, { name: 'Iran' }),
    ev('IR', 'ping-slash24', -4, 4, { name: 'Iran' }),
    ev('NL', 'merit-nt', -100, 100, { name: 'Netherlands' }),
    ev('XZ', 'mozilla', -3, 1, { name: 'Somewhere' }),
  ];
  const { rows } = buildRows(events, ANSWER_TIME);
  const html = [
    renderList(rows, TZ),
    ...rows.map((r) => renderDetail(r, TZ)),
    buildView({ outcome: 'ok', events, answerTime: ANSWER_TIME, checkedAt: ANSWER_TIME, timeZone: TZ, mapCodes: new Set() }).listHtml,
  ].join('\n');

  // Test 7
  it('rendered HTML never contains a score number or the word "score"', () => {
    expect(html.toLowerCase()).not.toContain('score');
    expect(html).not.toMatch(/1887753|1,887,753|1\.88|99999999/);
  });

  // Test 8
  it('rendered HTML never contains people, users affected or a population figure', () => {
    const lower = html.toLowerCase();
    for (const word of ['people', 'users affected', 'population', 'million', 'inhabitants']) {
      expect(lower).not.toContain(word);
    }
  });

  it('shows signals by their plain names, and unknown ones by their IODA name', () => {
    expect(html).toContain('Routing');
    expect(html).toContain('Active probing');
    expect(html).toContain('Telescope');
    expect(html).toContain('mozilla');
    expect(html).not.toMatch(/>bgp</);
  });

  it('a shape with no country code never claims that nothing was detected', () => {
    const html = renderDetailNothing(null, 'Kosovo');
    expect(html).toContain('Kosovo');
    expect(html).not.toContain('Nothing detected');
    expect(html).not.toContain('reports nothing');
  });

  it('escapes names from the answer', () => {
    const bad = buildRows([ev('ZZ', 'bgp', -1, 1, { name: '<img src=x onerror=alert(1)>' })], ANSWER_TIME).rows;
    expect(renderList(bad, TZ)).not.toContain('<img');
    expect(renderDetail(bad[0], TZ)).not.toContain('<img');
  });
});

describe('time', () => {
  // Test 10
  it('formats local time with the zone label for a fixed time zone', () => {
    const t = Date.UTC(2026, 11, 6, 5, 40) / 1000; // 05:40 UTC
    expect(formatTime(t, 'Europe/Berlin')).toBe('6 Dec, 06:40 CET');
    expect(formatTime(t, 'Asia/Kolkata')).toBe('6 Dec, 11:10 GMT+5:30');
    expect(formatTime(t, 'UTC')).toBe('6 Dec, 05:40 UTC');
  });
});

describe('page states', () => {
  // Test 11
  it('error and timeout give the error message and no coloured countries', async () => {
    const failing = () => Promise.reject(new TypeError('Failed to fetch')); // what a CORS-less 503 looks like
    const hanging = () => new Promise(() => {});
    const serverError = () => Promise.resolve(new Response('<h1>Service Unavailable</h1>', { status: 503 }));

    for (const fetchFn of [failing, hanging, serverError]) {
      const result = await loadEvents('https://api.ioda.inetintel.cc.gatech.edu/v2/x', { fetchFn, timeoutMs: 20 });
      expect(['error', 'timeout']).toContain(result.outcome);
      const view = buildView({ ...result, checkedAt: ANSWER_TIME, timeZone: TZ, mapCodes: new Set(['IR']) });
      expect(view.messageHtml).toContain(MESSAGES.error);
      expect(view.states).toEqual({});
      expect(view.listHtml).toBe('');
    }
    const timedOut = await loadEvents('https://api.ioda.inetintel.cc.gatech.edu/v2/x', { fetchFn: hanging, timeoutMs: 20 });
    expect(timedOut.outcome).toBe('timeout');
  });

  // Test 12
  it('no events give the empty message', () => {
    const view = buildView({ outcome: 'ok', events: [], answerTime: ANSWER_TIME, checkedAt: ANSWER_TIME, timeZone: TZ, mapCodes: new Set() });
    expect(view.messageHtml).toContain(MESSAGES.empty);
    expect(view.states).toEqual({});
  });

  it("a good answer is read, with IODA's answer time", async () => {
    const body = { type: 'outages.events', metadata: { responseTime: '2026-12-06T04:15:00+00:00' }, error: null, data: [ev('IR', 'bgp', -1, 1)] };
    const fetchFn = () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    const result = await loadEvents('https://api.ioda.inetintel.cc.gatech.edu/v2/x', { fetchFn, timeoutMs: 1000 });
    expect(result.outcome).toBe('ok');
    expect(result.events).toHaveLength(1);
    expect(result.answerTime).toBe(ANSWER_TIME);
  });

  it('the loading message says it can take up to 30 seconds', () => {
    expect(renderMessage('loading')).toContain('Asking IODA… this can take up to 30 seconds.');
  });
});

describe('credits', () => {
  // Test 13
  it('the footer has the IODA credit line exactly, and the Natural Earth line', () => {
    const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const footer = /<footer[^>]*>([\s\S]*?)<\/footer>/.exec(html)[1];
    const text = footer.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    expect(text).toContain('Outage data: IODA, Georgia Tech. Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved.');
    expect(text).toContain('Map: Natural Earth (public domain).');
    expect(footer).toContain('<a href="https://ioda.inetintel.cc.gatech.edu">IODA</a>');
  });
});
