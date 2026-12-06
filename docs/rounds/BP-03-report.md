# BP-03 report: close the 14-day blind spot

Written 2026-12-06 for the reviewer. Branch `bp-03-lookback`.

## Part A: pass bar (committed and pushed before the first call)

Lookback tested: 60 days (`extendWindow=5184000`), matching the 60 days IODA's own dashboard shows.

`scripts/check-lookback.mjs` makes 3 calls in a row, at least 2 seconds apart, and saves each raw answer to `local-data/bp03/` (gitignored):

1. Last 24 hours, IODA's default lookback (no `extendWindow`): the baseline.
2. Last 24 hours, `extendWindow=5184000`.
3. Last 7 days, `extendWindow=5184000`.

It then compares the answers offline and prints counts only.

| Line | Question | Passes when |
|---|---|---|
| 1. Accepted | Does IODA take the setting? | Calls 2 and 3 return HTTP 200, and each answer's `requestParameters.extendWindow` is 5184000. |
| 2. Nothing lost | Does the longer lookback keep everything the default finds? | Every (country, signal) pair in call 1 is in call 2. For an event present in both, call 2's start is the same or earlier. |
| 3. Old events found | Does it find what the default missed? | Every event in call 2 that started more than 14 days before its window is listed in this report (country, signal, start). Zero is allowed, but then the Tajikistan case cannot be confirmed today, and the report says so. |
| 4. One call is enough | Can the 7-day answer serve the 24-hour view? | Call 3, filtered to events that overlap the 24 hours before its `until`, has exactly the same (country, signal, start) keys as call 2. Durations of still-running events may differ by a few seconds. |
| 5. Still light | Is the answer still quick and small? | Call 3 is under 15 seconds and under 300 KB, and has fewer than 500 events. |

How the comparisons are done (fixed now, before any answer is seen):

- **"Present in both" (line 2):** an event in call 1 is matched to an event in call 2 with the same country and signal whose time span overlaps it. Spans overlap when each starts before the other ends. An event in call 1 with no such match counts as lost.
- **"Its window" (line 3):** call 2's `from` parameter. "More than 14 days before" means a start earlier than `from` minus 1,209,600 s.
- **"Overlap the 24 hours before its `until`" (line 4):** start before `until`, and start plus duration after `until` minus 86,400 s.
- **Times** are read from IODA's `start` and `duration` fields, in Unix seconds.

What the page does after the check:

- **Lines 1 to 5 pass:** one call per load, for the last 7 days with the 60-day lookback. The 24-hour view and the quiet line are filtered from that answer. Switching windows makes no call.
- **Lines 1 to 3 pass, 4 or 5 fails:** keep BP-02's design, with the 60-day lookback added to every call.
- **Line 1 fails:** no page code changes, plus one DRAFT line under the map: "Outages that began more than 14 days before this window may be missing (an IODA limit)."

## Part A: result

(Filled in after the calls.)
