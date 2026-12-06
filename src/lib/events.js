// Turns IODA's country outage events into one row per country, with a state.
// Pure functions: no network, no page. Used by the page and by scripts/smoke-ioda.mjs.

import { countryName } from './names.js?v=6d8f888e4b';

// An event counts as "ongoing" when it ends within this many seconds of IODA's answer time.
// IODA's events have a start and a duration but no clear "still going" flag (BP-00: status was 0 every time).
export const ONGOING_WINDOW_S = 30 * 60;

// How many different signals must overlap in time before a country is called an outage.
export const SIGNALS_NEEDED = 2;

// Plain names for IODA's signals (DRAFT wording). Any other signal is shown by its IODA name.
export const SIGNALS = {
  bgp: {
    name: 'Routing',
    explain: "Whether the country's networks are still announced to the rest of the internet.",
  },
  'ping-slash24': {
    name: 'Active probing',
    explain: 'Whether addresses in the country still answer when IODA checks them.',
  },
  'merit-nt': {
    name: 'Telescope',
    explain: 'How much stray background traffic still arrives from the country.',
  },
  gtr: {
    name: 'Google traffic',
    explain: "How much traffic Google's services still get from the country.",
  },
};

export function signalName(signal) {
  return SIGNALS[signal] ? SIGNALS[signal].name : signal;
}

export function signalExplanation(signal) {
  return SIGNALS[signal] ? SIGNALS[signal].explain : null;
}

export function isKnownSignal(signal) {
  return Object.hasOwn(SIGNALS, signal);
}

// IODA names an event's place as "country/IR".
export function countryOfEvent(event) {
  if (!event || typeof event.location !== 'string') return null;
  const m = /^country\/([A-Za-z]{2})$/.exec(event.location);
  return m ? m[1].toUpperCase() : null;
}

// One event, reduced to what the page uses. IODA's score is dropped here on purpose: it is never shown or used.
export function normaliseEvent(raw) {
  const code = countryOfEvent(raw);
  const signal = raw && typeof raw.datasource === 'string' && raw.datasource ? raw.datasource : null;
  const start = raw ? Number(raw.start) : NaN;
  const duration = raw ? Number(raw.duration) : NaN;
  if (!code || !signal || !Number.isFinite(start) || !Number.isFinite(duration) || duration < 0) return null;
  return {
    code,
    name: countryName(code, typeof raw.location_name === 'string' ? raw.location_name : ''), // common name, else IODA's
    signal,
    start,
    end: start + duration,
  };
}

export function isOngoing(end, answerTime) {
  return end >= answerTime - ONGOING_WINDOW_S;
}

// Do two time spans share any time? Spans that only touch (one ends as the other starts) do not.
function overlaps(a, b) {
  return a.start < b.end && b.start < a.end;
}

// "outage" when events from at least SIGNALS_NEEDED different signals overlap in time; otherwise "one-signal".
// With SIGNALS_NEEDED = 2 this is: some pair of events from different signals overlaps.
export function countryState(events) {
  if (SIGNALS_NEEDED <= 1) return events.length ? 'outage' : 'one-signal';
  for (let i = 0; i < events.length; i += 1) {
    for (let j = i + 1; j < events.length; j += 1) {
      if (events[i].signal !== events[j].signal && overlaps(events[i], events[j])) return 'outage';
    }
  }
  return 'one-signal';
}

// The times when events from 2 different signals overlap. Returns { start, end } or null.
// A one-signal country has none. With SIGNALS_NEEDED = 1 every event counts.
export function agreementSpan(events) {
  let start = Infinity;
  let end = -Infinity;
  for (let i = 0; i < events.length; i += 1) {
    if (SIGNALS_NEEDED <= 1) {
      start = Math.min(start, events[i].start);
      end = Math.max(end, events[i].end);
      continue;
    }
    for (let j = i + 1; j < events.length; j += 1) {
      const a = events[i];
      const b = events[j];
      if (a.signal !== b.signal && overlaps(a, b)) {
        start = Math.min(start, Math.max(a.start, b.start));
        end = Math.max(end, Math.min(a.end, b.end));
      }
    }
  }
  return Number.isFinite(start) ? { start, end } : null;
}

// The raw IODA events whose time overlaps the given span before "until": they start before "until"
// and end after its start. An event that only touches the span's start (ends exactly there) is not in it.
// Events are kept whole, so a long outage keeps its real start, weeks before the span.
export function filterToWindow(rawEvents, until, seconds) {
  const from = until - seconds;
  return (Array.isArray(rawEvents) ? rawEvents : []).filter((raw) => {
    const start = Number(raw && raw.start);
    const end = start + Number(raw && raw.duration);
    return start < until && end > from;
  });
}

// IODA events -> one row per country, newest start first. Never sorted or filtered by score.
// For an outage, the row's start and end are when the signals agreed, so "ongoing" means they still agree.
// For one signal only, they span all of the country's events. Each signal's own times stay in row.events.
export function buildRows(rawEvents, answerTime) {
  const skipped = { noCountry: 0, noSignal: 0, badTime: 0 };
  const byCode = new Map();
  for (const raw of Array.isArray(rawEvents) ? rawEvents : []) {
    const e = normaliseEvent(raw);
    if (!e) {
      if (!countryOfEvent(raw)) skipped.noCountry += 1;
      else if (!raw.datasource) skipped.noSignal += 1;
      else skipped.badTime += 1;
      continue;
    }
    if (!byCode.has(e.code)) byCode.set(e.code, []);
    byCode.get(e.code).push(e);
  }

  const rows = [];
  for (const [code, events] of byCode) {
    events.sort((a, b) => a.start - b.start || a.signal.localeCompare(b.signal));
    const state = countryState(events);
    const agreed = state === 'outage' ? agreementSpan(events) : null;
    const start = agreed ? agreed.start : Math.min(...events.map((e) => e.start));
    const end = agreed ? agreed.end : Math.max(...events.map((e) => e.end));
    rows.push({
      code,
      name: events[0].name,
      state,
      signals: [...new Set(events.map((e) => e.signal))],
      events: events.map((e) => ({ ...e, ongoing: isOngoing(e.end, answerTime) })),
      start,
      end,
      ongoing: isOngoing(end, answerTime),
    });
  }
  rows.sort((a, b) => b.start - a.start || a.name.localeCompare(b.name));
  return { rows, skipped };
}

// Country code -> state, for colouring the map.
export function mapStates(rows) {
  return Object.fromEntries(rows.map((r) => [r.code, r.state]));
}
