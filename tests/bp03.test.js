import { describe, it, expect } from 'vitest';
import { ANSWER_TIME, HOUR, ev } from './fixtures.js';
import { buildRows } from '../src/lib/events.js';
import { renderList, renderDetail } from '../src/lib/render.js';
import { eventsUrl, LOOKBACK_S } from '../src/lib/ioda.js';

const DAY = 24 * HOUR;
const TZ = 'UTC';

describe('the 60-day lookback', () => {
  // Test 1
  it('the events URL asks IODA to look back 60 days (extendWindow=5184000)', () => {
    expect(LOOKBACK_S).toBe(5184000);
    for (const windowKey of ['24h', '7d']) {
      const url = new URL(eventsUrl(windowKey, ANSWER_TIME));
      expect(url.searchParams.get('extendWindow')).toBe('5184000');
      expect(url.searchParams.get('entityType')).toBe('country');
    }
  });

  it('keeps the window itself unchanged', () => {
    const url = new URL(eventsUrl('24h', ANSWER_TIME));
    expect(Number(url.searchParams.get('until')) - Number(url.searchParams.get('from'))).toBe(DAY / 1);
  });
});

describe('real start times', () => {
  // Test 5: an event still running since 2026-11-06 04:15 UTC (30 days before the answer)
  const longRunning = ev('AM', 'bgp', -30 * 24, 30 * 24, { name: 'Armenia' });
  const [row] = buildRows([longRunning], ANSWER_TIME).rows;

  it('the list shows the real start, weeks before the window', () => {
    expect(row.start).toBe(ANSWER_TIME - 30 * DAY);
    expect(renderList([row], TZ)).toContain('6 Nov, 04:15 UTC');
    expect(renderList([row], TZ)).toContain('Ongoing');
  });

  it('the detail panel shows the real start, weeks before the window', () => {
    const html = renderDetail(row, TZ);
    expect(html).toContain('Started 6 Nov, 04:15 UTC. Ongoing.');
    expect(html).toContain('6 Nov, 04:15 UTC to Ongoing');
  });
});
