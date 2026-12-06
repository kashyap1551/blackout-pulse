// The one IODA call the page makes, and IODA's addresses. The fetch function is passed in,
// so tests can hand in a fake one and never touch the network.

export const IODA_API = 'https://api.ioda.inetintel.cc.gatech.edu/v2';
export const IODA_SITE = 'https://ioda.inetintel.cc.gatech.edu';
export const TIMEOUT_MS = 30000;
// How far before the window IODA looks for events that are still active in it (its "extendWindow").
// IODA's default is 14 days, which missed still-running outages that began earlier (BP-02, BP-03).
// 60 days matches what IODA's own dashboard shows.
export const LOOKBACK_S = 60 * 24 * 3600;
// IODA returns at most this many events per answer unless asked for more (BP-00 saw "limit": 500).
export const IODA_EVENT_LIMIT = 500;

export const WINDOWS = {
  '24h': { label: 'Last 24 hours', seconds: 24 * 3600 },
  '7d': { label: 'Last 7 days', seconds: 7 * 24 * 3600 },
};

export function eventsUrl(windowKey, nowSeconds) {
  const span = WINDOWS[windowKey].seconds;
  const until = Math.floor(nowSeconds);
  return `${IODA_API}/outages/events?entityType=country&from=${until - span}&until=${until}&extendWindow=${LOOKBACK_S}`;
}

export function countryPageUrl(code) {
  return `${IODA_SITE}/country/${encodeURIComponent(code)}`;
}

// -> { outcome: 'ok', events, answerTime } | { outcome: 'error' } | { outcome: 'timeout' }
// A server error page without CORS headers reaches a browser as a failed request: both are 'error'.
export async function loadEvents(url, { fetchFn = globalThis.fetch, timeoutMs = TIMEOUT_MS, nowFn = Date.now } = {}) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ outcome: 'timeout' });
    }, timeoutMs);
  });
  const request = (async () => {
    try {
      const res = await fetchFn(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) return { outcome: 'error' };
      const body = await res.json();
      if (!body || !Array.isArray(body.data) || body.error) return { outcome: 'error' };
      const stated = body.metadata && Date.parse(body.metadata.responseTime);
      const answerTime = Math.floor((Number.isFinite(stated) ? stated : nowFn()) / 1000);
      return { outcome: 'ok', events: body.data, answerTime };
    } catch {
      return { outcome: 'error' };
    }
  })();
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
