// Turns IODA's country outage events into one row per country, with a state.
// Pure functions: no network, no page. Used by the page and by scripts/smoke-ioda.mjs.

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
    name: typeof raw.location_name === 'string' && raw.location_name ? raw.location_name : code,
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

// IODA events -> one row per country, newest start first. Never sorted or filtered by score.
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
    const start = Math.min(...events.map((e) => e.start));
    const end = Math.max(...events.map((e) => e.end));
    rows.push({
      code,
      name: events[0].name,
      state: countryState(events),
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
