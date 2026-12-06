# Decisions

- 2026-12-06 (BP-00): IODA fails the Day 0 pass bar on line 4: it publishes no data terms, and every API answer says "Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." So no PRD was written and nothing else is built until the owner chooses between asking IODA for written permission and a Cloudflare Radar Day 0.
- 2026-12-06 [BP-01] Owner decision: show IODA data on the public page with a visible copyright credit, without asking IODA for written permission. Reason: free, non-commercial dashboard; the data is publicly reachable. Risk accepted: IODA publishes no data licence (BP-00 line 4 failed). If Georgia Tech asks, IODA data is removed.
- 2026-12-06 [BP-01] No "people affected" number in v1. The page shows no population or user counts at all.
- 2026-12-06 [BP-01] Never rank or colour a country by one signal alone. v1 rule: a country is an "outage" only when events from at least 2 different signals overlap in time. One signal alone is shown as "one signal only", in a muted style, with that label.
- 2026-12-06 [BP-01] "Normal" (the baseline) is not decided by us in v1. The page shows IODA's own detections and says so.
- 2026-12-06 [BP-01] Cloudflare Radar is parked. It may come back later as a second source or a backup.
- 2026-12-06 [BP-01] No ranking by IODA's score. The list is sorted by start time, newest first. Scores are never shown.
