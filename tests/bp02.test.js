import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER_TIME, ev } from './fixtures.js';
import { buildRows } from '../src/lib/events.js';
import { buildView, renderQuietLine, escapeHtml, CUT_OFF_MESSAGE } from '../src/lib/render.js';
import { countryName } from '../src/lib/names.js';
import { IODA_EVENT_LIMIT } from '../src/lib/ioda.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const TZ = 'Europe/Berlin';
const rows = (events) => buildRows(events, ANSWER_TIME).rows;

// Building blocks
const outage = (code) => [ev(code, 'bgp', -5, 5), ev(code, 'ping-slash24', -4, 4)];
const oneSignal = (code) => [ev(code, 'merit-nt', -5, 5)];
const quiet24 = rows([...oneSignal('NL'), ...oneSignal('SE')]);
const sevenDay = (events) => ({ outcome: 'ok', rows: rows(events) });

describe('the quiet line', () => {
  // 1
  it('says how many countries had an outage in 7 days, with the button', () => {
    const html = renderQuietLine({
      windowKey: '24h', outcome: 'ok', rows: quiet24,
      sevenDay: sevenDay([...outage('ML'), ...outage('PF'), ...outage('BF'), ...outage('KN')]),
    });
    expect(html).toContain('Quiet in the last 24 hours: no country where two signals agree. Last 7 days: 4 countries had an outage.');
    expect(html).toMatch(/<button[^>]*>Show the last 7 days<\/button>/);
  });

  // 2
  it('says "1 country had an outage" for one country', () => {
    const html = renderQuietLine({ windowKey: '24h', outcome: 'ok', rows: quiet24, sevenDay: sevenDay(outage('ML')) });
    expect(html).toContain('Last 7 days: 1 country had an outage.');
    expect(html).not.toContain('1 countries');
  });

  // 3
  it('uses the second wording, with no button, when 7 days were quiet too', () => {
    const html = renderQuietLine({ windowKey: '24h', outcome: 'ok', rows: quiet24, sevenDay: sevenDay(oneSignal('DE')) });
    expect(html).toContain('Quiet in the last 24 hours and the last 7 days: no country where two signals agree.');
    expect(html).not.toContain('<button');
  });

  // 4
  it('is not shown when the 24-hour view has an outage', () => {
    const html = renderQuietLine({
      windowKey: '24h', outcome: 'ok', rows: rows([...outage('IR'), ...oneSignal('NL')]),
      sevenDay: sevenDay(outage('IR')),
    });
    expect(html).toBe('');
  });

  // 5
  it('is not shown on error, timeout or while loading', () => {
    for (const outcome of ['error', 'timeout', 'loading']) {
      expect(renderQuietLine({ windowKey: '24h', outcome, rows: [], sevenDay: sevenDay(outage('ML')) })).toBe('');
    }
    // The 7-day count is still on its way: nothing yet.
    expect(renderQuietLine({ windowKey: '24h', outcome: 'ok', rows: quiet24, sevenDay: { outcome: 'loading', rows: [] } })).toBe('');
    expect(renderQuietLine({ windowKey: '24h', outcome: 'ok', rows: quiet24, sevenDay: null })).toBe('');
  });

  // 6
  it('is not shown in the 7-day view', () => {
    expect(renderQuietLine({ windowKey: '7d', outcome: 'ok', rows: quiet24, sevenDay: sevenDay(outage('ML')) })).toBe('');
  });

  // 7
  it('never counts "one signal only" countries', () => {
    const html = renderQuietLine({
      windowKey: '24h', outcome: 'ok', rows: quiet24,
      sevenDay: sevenDay([...outage('ML'), ...oneSignal('NL'), ...oneSignal('SE'), ...oneSignal('DE')]),
    });
    expect(html).toContain('Last 7 days: 1 country had an outage.');
  });

  it('still points to the last 7 days when the 7-day count could not be fetched', () => {
    const html = renderQuietLine({ windowKey: '24h', outcome: 'ok', rows: quiet24, sevenDay: { outcome: 'error', rows: [] } });
    expect(html).toContain('Quiet in the last 24 hours: no country where two signals agree.');
    expect(html).not.toMatch(/\d+ countr/);
    expect(html).toContain('Show the last 7 days');
  });

  it('is part of the view only for a quiet 24-hour answer', () => {
    const base = { answerTime: ANSWER_TIME, checkedAt: ANSWER_TIME, timeZone: TZ, mapCodes: new Set() };
    const quietView = buildView({ ...base, outcome: 'ok', events: oneSignal('NL'), windowKey: '24h', sevenDay: sevenDay(outage('ML')) });
    expect(quietView.quietHtml).toContain('1 country had an outage');
    const errorView = buildView({ ...base, outcome: 'error', windowKey: '24h', sevenDay: sevenDay(outage('ML')) });
    expect(errorView.quietHtml).toBe('');
  });
});

describe('country names', () => {
  it('uses common English names', () => {
    const expected = {
      SZ: 'Eswatini', MK: 'North Macedonia', CI: "Côte d'Ivoire", LA: 'Laos', KN: 'Saint Kitts and Nevis',
      US: 'United States', RU: 'Russia', IR: 'Iran', XK: 'Kosovo', DE: 'Germany', IN: 'India',
      AE: 'United Arab Emirates', NL: 'Netherlands', GB: 'United Kingdom',
    };
    for (const [code, name] of Object.entries(expected)) expect(countryName(code, 'IODA name')).toBe(name);
  });

  it("falls back to IODA's name, then to the code", () => {
    expect(countryName('ZZ', 'Somewhere Else')).toBe('Somewhere Else');
    expect(countryName('ZZ', '')).toBe('ZZ');
  });

  it('the list uses the common name, not the one in the answer', () => {
    const [row] = rows([ev('SZ', 'bgp', -2, 1, { name: 'Swaziland' })]);
    expect(row.name).toBe('Eswatini');
  });
});

describe("IODA's cut-off", () => {
  const base = { outcome: 'ok', answerTime: ANSWER_TIME, checkedAt: ANSWER_TIME, timeZone: TZ, mapCodes: new Set() };
  const many = (n) => Array.from({ length: n }, (_, i) => ev(`A${String.fromCharCode(65 + (i % 26))}`, 'bgp', -1 - i / 100, 0.5));

  it('warns when an answer has 500 or more events', () => {
    expect(IODA_EVENT_LIMIT).toBe(500);
    expect(buildView({ ...base, events: many(500) }).warningHtml).toContain(escapeHtml(CUT_OFF_MESSAGE));
    expect(CUT_OFF_MESSAGE).toBe("IODA's list may be incomplete for this window.");
  });

  it('does not warn below 500', () => {
    expect(buildView({ ...base, events: many(499) }).warningHtml).toBe('');
  });
});

describe('Kosovo, link preview, favicon and Pages', () => {
  it('colours the Kosovo shape with XK', () => {
    expect(read('assets/world.svg')).toMatch(/data-iso2="XK" data-name="Kosovo"/);
  });

  it('has the link preview and canonical address', () => {
    const html = read('index.html');
    const live = 'https://kashyap1551.github.io/blackout-pulse/';
    expect(html).toContain(`<link rel="canonical" href="${live}">`);
    expect(html).toContain(`<meta property="og:url" content="${live}">`);
    expect(html).toContain('<meta property="og:title" content="Blackout Pulse: where the internet is down right now">');
    expect(html).toContain('<meta property="og:description" content="Where the internet is down right now, as detected by IODA.">');
    expect(html).toContain(`<meta property="og:image" content="${live}preview.jpg">`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(existsSync(path.join(ROOT, 'preview.jpg'))).toBe(true);
  });

  it('has a favicon and serves files as they are on Pages', () => {
    expect(read('index.html')).toContain('<link rel="icon" href="favicon.svg" type="image/svg+xml">');
    expect(read('favicon.svg')).toContain('#3EE6C1');
    expect(existsSync(path.join(ROOT, '.nojekyll'))).toBe(true);
  });

  it('keeps the Content-Security-Policy', () => {
    expect(read('index.html')).toContain("connect-src 'self' https://api.ioda.inetintel.cc.gatech.edu");
  });
});
