# Decisions

- 2026-12-06 (BP-00): IODA fails the Day 0 pass bar on line 4: it publishes no data terms, and every API answer says "Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." So no PRD was written and nothing else is built until the owner chooses between asking IODA for written permission and a Cloudflare Radar Day 0.
- 2026-12-06 [BP-01] Owner decision: show IODA data on the public page with a visible copyright credit, without asking IODA for written permission. Reason: free, non-commercial dashboard; the data is publicly reachable. Risk accepted: IODA publishes no data licence (BP-00 line 4 failed). If Georgia Tech asks, IODA data is removed.
- 2026-12-06 [BP-01] No "people affected" number in v1. The page shows no population or user counts at all.
- 2026-12-06 [BP-01] Never rank or colour a country by one signal alone. v1 rule: a country is an "outage" only when events from at least 2 different signals overlap in time. One signal alone is shown as "one signal only", in a muted style, with that label.
- 2026-12-06 [BP-01] "Normal" (the baseline) is not decided by us in v1. The page shows IODA's own detections and says so.
- 2026-12-06 [BP-01] Cloudflare Radar is parked. It may come back later as a second source or a backup.
- 2026-12-06 [BP-01] No ranking by IODA's score. The list is sorted by start time, newest first. Scores are never shown.
- 2026-12-06 [BP-02] The page opens on "Last 24 hours". A quiet map is the honest answer on a quiet day.
- 2026-12-06 [BP-02] An outage row runs only while 2 signals agree; each signal's own times stay in the detail panel. (BP-01 judgement call 1, accepted.)
- 2026-12-06 [BP-02] GitHub Pages publishes `main` from the repository root. Every merge to `main` goes live.
- 2026-12-06 [BP-02] Kosovo's map shape is coloured with IODA's code `XK`.
- 2026-12-06 [BP-03] Every IODA call asks for a 60-day lookback (`extendWindow=5184000`). Reason: IODA's default 14 days missed still-running outages that began earlier and gave some a later start than their real one; 60 days matches what IODA's own dashboard shows. The BP-03 check confirmed IODA accepts it, loses nothing, and found 6 older events (5 still running, one since 8 October).
- 2026-12-06 [BP-03] The page still makes one call per window, plus a 7-day call when the 24 hours are quiet (at most 2 per load). The one-call design failed its pass bar by 1 key, caused by the 12 seconds between the two test calls rather than by IODA's data. Open for the reviewer.
- 2026-12-06 [BP-04] One IODA call per visit, accepted on BP-03's evidence: filtered to the same 24 hours, the 7-day answer held exactly the same 39 events as the 24-hour answer. BP-03's line 4 failed only on the 12 seconds between two calls, and one call removes that edge by construction. The page asks once for the last 7 days with the 60-day lookback and builds the 24-hour view, the 7-day view and the quiet line from that answer.
- 2026-12-06 [BP-04] Page files carry a version tag taken from their own content, so every release is fetched fresh.
