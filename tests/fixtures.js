// Hand-written fixtures shaped like the IODA country events BP-00 saw (format "codf").
// No real data: names and numbers are made up for the tests.

export const ANSWER_TIME = 1796530500; // 2026-12-06 04:15:00 UTC, when "IODA answered"
export const HOUR = 3600;

export function ev(code, datasource, startOffsetH, durationH, extra = {}) {
  return {
    location: `country/${code}`,
    start: ANSWER_TIME + startOffsetH * HOUR,
    duration: durationH * HOUR,
    uncertainty: null,
    method: datasource === 'gtr' ? 'sarima' : 'median',
    datasource,
    status: 0,
    fraction: null,
    score: 1887753.9114114116,
    location_name: extra.name || `Country ${code}`,
    overlaps_window: true,
    ...extra,
  };
}
