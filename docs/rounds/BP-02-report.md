# BP-02 report: quiet line, CI and polish

Written 2026-12-06 for the reviewer. Branch `bp-02-polish`.

## Part A: can one 7-day answer serve both windows?

### Pass bar (written before looking at the result)

Data: the two saved BP-01 answers in `local-data/bp01/` (`events-24h.json` and `events-7d.json`), no new calls.

1. Take every event in the 7-day answer and keep those that overlap the 24 hours before the 7-day answer's time. "Overlap" means the event started before that time and ended after the time minus 24 hours. The 7-day answer's time is its `until` parameter (the end of the window it was asked for).
2. Key each event by (country, signal, start), in both the filtered set and the 24-hour answer.
3. **Pass** if the two sets of keys are identical. Durations of still-running events may differ by a few seconds (the answers were taken seconds apart); that is allowed and reported, not failed.
4. **Fail** if any key is in one set and not the other. The report then says which set had the extra keys and why.

### Result: fail

The 24-hour answer was asked for at 06:10:19 UTC and the 7-day answer at 06:10:29 UTC, 10 seconds apart. The 7-day answer has 112 events. Filtered to the 24 hours before its `until` (06:10:26 UTC), 35 remain; the 24-hour answer has 34. 32 keys match. The 3 that do not are all Routing (`bgp`) events:

| Key (country, signal, start) | In | What it is |
|---|---|---|
| LA, bgp, 2026-11-20 22:35 UTC | filtered 7-day only | Laos. The same event as the next row: both end at 2026-12-05 14:55 UTC. |
| LA, bgp, 2026-12-05 13:50 UTC | 24-hour only | Laos, with a later start. IODA groups the same alerts into an event with a different start depending on the window asked for. |
| TJ, bgp, 2026-11-17 13:25 UTC | filtered 7-day only | Tajikistan, still running when called. It is missing from the 24-hour answer. Likely reason: IODA looks back at most 14 days (`extendWindow`, 1,209,600 s) before the start of the window asked for. 17 Nov is more than 14 days before the 24-hour window's start (5 Dec), but not before the 7-day window's start (29 Nov). |

Of the 32 matching keys, 23 had durations that differed, by at most 10 seconds (still-running events, answers taken 10 seconds apart). The bar allows that.

Neither difference changed a state: Laos and Tajikistan are "one signal only" in both. The Tajikistan case suggests the 7-day answer is the more complete one for long-running events. That is an observation for the reviewer, not a change in this round.

**What the page does, as the round says for a fail:** one call per window. When the 24-hour view has no outage, the page makes one more call, for 7 days, to get the count for the quiet line. At most 2 calls per page load.
