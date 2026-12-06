// The page's one IODA call per visit, and the views built from it.
// One answer for the last 7 days (with the 60-day lookback) gives the 24-hour view, the 7-day view
// and the quiet line. Nothing here touches the page, so tests can drive it with a fake fetch and clock.

import { eventsUrl, loadEvents, WINDOWS } from './ioda.js?v=6d8f888e4b';
import { buildRows, filterToWindow } from './events.js?v=6d8f888e4b';
import { buildView } from './render.js?v=6d8f888e4b';

// An answer is reused for this long. After that, the next switch between windows asks IODA again.
export const REUSE_MS = 5 * 60 * 1000;

// get() -> Promise of { result, until, checkedAt, arrivedMs }. It makes a call only when there is no
// good answer younger than REUSE_MS, and never while another call is on its way. Failures are not reused.
export function createAnswerSource({ fetchFn = globalThis.fetch, nowMs = Date.now, timeoutMs, reuseMs = REUSE_MS } = {}) {
  let saved = null;
  let inFlight = null;
  return {
    get() {
      if (saved && nowMs() - saved.arrivedMs < reuseMs) return Promise.resolve(saved);
      if (!inFlight) {
        const until = Math.floor(nowMs() / 1000);
        inFlight = loadEvents(eventsUrl('7d', until), { fetchFn, nowFn: nowMs, ...(timeoutMs ? { timeoutMs } : {}) }).then((result) => {
          const answer = { result, until, checkedAt: Math.floor(nowMs() / 1000), arrivedMs: nowMs() };
          if (result.outcome === 'ok') saved = answer;
          inFlight = null;
          return answer;
        });
      }
      return inFlight;
    },
  };
}

// The view for one window, from the one answer. The 24-hour view is the events overlapping the 24 hours
// before the request's "until"; the 7-day view is the whole answer. Both show the same "Checked at".
export function buildWindowView(answer, { windowKey, timeZone, mapCodes = new Set() }) {
  const { result, until, checkedAt } = answer;
  const base = { outcome: result.outcome, checkedAt, timeZone, mapCodes, windowKey, windowLabel: WINDOWS[windowKey].label };
  if (result.outcome !== 'ok') return buildView(base);
  const all = result.events;
  const events = windowKey === '7d' ? all : filterToWindow(all, until, WINDOWS[windowKey].seconds);
  const sevenDay = windowKey === '24h' ? { outcome: 'ok', rows: buildRows(all, result.answerTime).rows } : null;
  return buildView({ ...base, events, answerTime: result.answerTime, sevenDay, answerEventCount: all.length });
}
