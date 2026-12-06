import { describe, it, expect } from 'vitest';
import { ANSWER_TIME, HOUR, ev } from './fixtures.js';
import { buildRows, filterToWindow } from '../src/lib/events.js';
import { renderList, escapeHtml, CUT_OFF_MESSAGE } from '../src/lib/render.js';
import { createAnswerSource, buildWindowView, REUSE_MS } from '../src/lib/answer.js';
import { LOOKBACK_S } from '../src/lib/ioda.js';

const DAY = 24 * HOUR;
const TZ = 'UTC';
const UNTIL = ANSWER_TIME; // the request's "until" in these tests

// A fake IODA: counts its calls, never touches the network, answers with the given events.
function fakeIoda(events, { ok = true } = {}) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    if (!ok) return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ data: events, metadata: { responseTime: new Date(ANSWER_TIME * 1000).toISOString() } }) };
  };
  return { fetchFn, calls };
}

// A fake clock in milliseconds that the test moves by hand.
function fakeClock(startSeconds = UNTIL) {
  let ms = startSeconds * 1000;
  return { now: () => ms, advance: (byMs) => { ms += byMs; } };
}

const view = (answer, windowKey) => buildWindowView(answer, { windowKey, timeZone: TZ, mapCodes: new Set() });
const answerOf = (events, extra = {}) => ({
  result: { outcome: 'ok', events, answerTime: ANSWER_TIME }, until: UNTIL, checkedAt: UNTIL + 2, ...extra,
});

describe('the 24-hour view, cut from the one 7-day answer', () => {
  // Test 1
  it('keeps an event that started 30 days ago and is still running, with its real start', () => {
    const armeniaLike = ev('AM', 'bgp', -30 * 24, 30 * 24, { name: 'Armenia' });
    const kept = filterToWindow([armeniaLike], UNTIL, DAY);
    expect(kept).toHaveLength(1);
    const [row] = buildRows(kept, ANSWER_TIME).rows;
    expect(row.start).toBe(UNTIL - 30 * DAY);
    expect(renderList([row], TZ).replace(/\u00a0/g, ' ')).toContain('6 Nov, 04:15 UTC'); // the list keeps times together with no-break spaces
  });

  // Test 2
  it('drops an event that ended 30 h ago, keeps one that ended 23 h ago, drops one that ended exactly 24 h ago', () => {
    const ended30 = ev('AA', 'bgp', -40, 10);
    const ended23 = ev('BB', 'bgp', -30, 7);
    const ended24 = ev('CC', 'bgp', -30, 6); // touches the window's start: touching spans do not overlap
    const kept = filterToWindow([ended30, ended23, ended24], UNTIL, DAY);
    expect(kept.map((e) => e.location)).toEqual(['country/BB']);
  });

  it('drops an event that starts at or after the request\'s "until"', () => {
    expect(filterToWindow([ev('DD', 'bgp', 0, 1)], UNTIL, DAY)).toEqual([]);
  });
});

describe('one call per visit', () => {
  // Test 3
  it('page load makes exactly 1 call; switching to 7d and back makes 0; a switch after 5 minutes makes 1', async () => {
    const ioda = fakeIoda([ev('NL', 'merit-nt', -5, 5)]);
    const clock = fakeClock();
    const source = createAnswerSource({ fetchFn: ioda.fetchFn, nowMs: clock.now });

    await source.get(); // page load, 24-hour view
    expect(ioda.calls).toHaveLength(1);
    const url = new URL(ioda.calls[0]);
    expect(Number(url.searchParams.get('until')) - Number(url.searchParams.get('from'))).toBe(7 * DAY);
    expect(Number(url.searchParams.get('extendWindow'))).toBe(LOOKBACK_S);

    clock.advance(60 * 1000);
    await source.get(); // switch to 7 days
    clock.advance(60 * 1000);
    await source.get(); // and back
    expect(ioda.calls).toHaveLength(1);

    clock.advance(REUSE_MS); // now more than 5 minutes after the answer arrived
    await source.get();
    expect(ioda.calls).toHaveLength(2);
    expect(REUSE_MS).toBe(5 * 60 * 1000);
  });

  it('never makes two calls at once', async () => {
    const ioda = fakeIoda([]);
    const source = createAnswerSource({ fetchFn: ioda.fetchFn, nowMs: fakeClock().now });
    await Promise.all([source.get(), source.get(), source.get()]);
    expect(ioda.calls).toHaveLength(1);
  });

  it('keeps the request\'s "until" with the answer', async () => {
    const ioda = fakeIoda([]);
    const source = createAnswerSource({ fetchFn: ioda.fetchFn, nowMs: fakeClock(UNTIL + 0.7).now });
    const answer = await source.get();
    expect(answer.until).toBe(UNTIL);
    expect(new URL(ioda.calls[0]).searchParams.get('until')).toBe(String(UNTIL));
  });

  it('a failed answer is not reused: the next switch asks again', async () => {
    const ioda = fakeIoda([], { ok: false });
    const source = createAnswerSource({ fetchFn: ioda.fetchFn, nowMs: fakeClock().now });
    await source.get();
    await source.get();
    expect(ioda.calls).toHaveLength(2);
  });

  // Test 4
  it("the quiet line's 7-day count comes from the same answer as the 24-hour view", async () => {
    const ioda = fakeIoda([
      ev('ML', 'bgp', -72, 5), ev('ML', 'ping-slash24', -71, 3), // an outage 3 days ago
      ev('NL', 'merit-nt', -5, 5), // one signal only, today
    ]);
    const source = createAnswerSource({ fetchFn: ioda.fetchFn, nowMs: fakeClock().now });
    const answer = await source.get();
    const day = view(answer, '24h');
    expect(day.rows.map((r) => r.code)).toEqual(['NL']);
    expect(day.quietHtml).toContain('Quiet in the last 24 hours: no country where two signals agree. Last 7 days: 1 country had an outage.');
    expect(view(answer, '7d').rows.map((r) => r.code).sort()).toEqual(['ML', 'NL']);
    expect(ioda.calls).toHaveLength(1);
  });

  // Test 5
  it('both views show the same "Checked at"', () => {
    const answer = answerOf([ev('NL', 'merit-nt', -5, 5), ev('ML', 'bgp', -72, 5)]);
    const day = view(answer, '24h');
    const week = view(answer, '7d');
    expect(day.checkedAtHtml).toContain('Checked at 6 Dec, 04:15 UTC.');
    expect(week.checkedAtHtml).toBe(day.checkedAtHtml);
  });

  // Test 6
  it('if the one call fails, both views show the error and there is no quiet line', () => {
    for (const outcome of ['error', 'timeout']) {
      const answer = { result: { outcome }, until: UNTIL, checkedAt: UNTIL };
      for (const windowKey of ['24h', '7d']) {
        const v = view(answer, windowKey);
        expect(v.messageHtml).toContain('IODA did not answer. Try again in a few minutes.');
        expect(v.quietHtml).toBe('');
        expect(v.rows).toEqual([]);
      }
    }
  });

  it("warns about IODA's cut-off in both views when the one answer has 500 events", () => {
    const many = Array.from({ length: 500 }, (_, i) => ev('AA', 'bgp', -100 - i / 10, 0.05));
    const answer = answerOf([...many, ev('NL', 'merit-nt', -5, 5)]);
    expect(view(answer, '24h').warningHtml).toContain(escapeHtml(CUT_OFF_MESSAGE));
    expect(view(answer, '7d').warningHtml).toContain(escapeHtml(CUT_OFF_MESSAGE));
  });
});
