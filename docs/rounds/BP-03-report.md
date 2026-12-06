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

The calls were made on 2026-12-06 between 07:04:45 and 07:05:05 UTC by `scripts/check-lookback.mjs`. All returned HTTP 200.

| Call | Window | Lookback | Events | Size | Time |
|---|---|---|---|---|---|
| 1 | last 24 hours | default (14 days) | 34 | 8.1 KB | 6.4 s |
| 2 | last 24 hours | 60 days | 39 | 9.2 KB | 9.6 s |
| 3 | last 7 days | 60 days | 116 | 26.2 KB | 12.2 s |

| Line | Result | Evidence |
|---|---|---|
| 1. Accepted | **Pass** | Calls 2 and 3: HTTP 200, `requestParameters.extendWindow` 5184000 in both. (Call 1, with no setting, reports IODA's default of 1209600.) |
| 2. Nothing lost | **Pass** | All 30 (country, signal) pairs in call 1 are in call 2. All 34 events in call 1 are matched in call 2: 33 have the same start and 1 an earlier one. None is later. The earlier one is Laos, Routing: 2026-12-05 13:50 UTC in call 1, its real start 2026-11-20 22:35 UTC in call 2. |
| 3. Old events found | **Pass: 6 events** | Started more than 14 days before call 2's window (before 2026-11-21 07:04 UTC). None of them is in call 1 with that start. See the table below. The Tajikistan case is confirmed. |
| 4. One call is enough | **Fail, by 1 key** | Call 3 filtered to the 24 hours before its `until` has 38 keys; call 2 has 39. Missing from the filtered call 3: Ethiopia, Routing, starting 2026-12-05 06:40 UTC. Nothing is extra. 28 still-running events differ in duration, by at most 12 seconds. |
| 5. Still light | **Pass** | Call 3: 12.2 s (under 15), 26.2 KB (under 300), 116 events (under 500). |

Line 3, events found only with the 60-day lookback:

| Country | Signal | Start | Still running when called |
|---|---|---|---|
| Armenia (AM) | Routing | 2026-10-08 16:20 UTC | yes |
| Seychelles (SC) | Routing | 2026-11-11 17:30 UTC | yes |
| Serbia (RS) | Routing | 2026-11-12 12:25 UTC | yes |
| Cook Islands (CK) | Routing | 2026-11-12 22:30 UTC | yes |
| Tajikistan (TJ) | Routing | 2026-11-17 13:25 UTC | yes |
| Laos (LA) | Routing | 2026-11-20 22:35 UTC | no (the real start of the event call 1 dated 5 Dec) |

Five still-running outages, one of them running since 8 October, were missing from the 24-hour view with IODA's default lookback.

**Why line 4 failed: timing, not data.** Call 3 was made 12 seconds after call 2, so its 24-hour window starts 12 seconds later. The Ethiopia event ended at 07:05:00 UTC. That is 7 seconds inside call 2's window (from 07:04:53) and 5 seconds before call 3's window (from 07:05:05). For the report only, I repeated the filter offline with call 2's `until` instead of call 3's: then both sets have the same 39 keys. The verdict stands as a fail, because the bar fixed in advance said "the 24 hours before its `until`".

**What the page does:** lines 1 to 3 pass and line 4 fails, so the page keeps BP-02's design (one call per window, plus a 7-day call when the 24 hours are quiet) and adds the 60-day lookback to every call.

## Which branch was built

**Lines 1 to 3 pass, line 4 fails.** As the round says: BP-02's design is kept (one call per window, plus one 7-day call when the 24 hours are quiet, at most 2 per page load), and every call now asks for the 60-day lookback. No one-call code was built.

## What changed

- `src/lib/ioda.js`: `LOOKBACK_S` (60 days, 5,184,000 s), and `eventsUrl` adds `&extendWindow=5184000` to every events call, for both windows. This is the only page code that changed.
- `scripts/check-lookback.mjs`: the Part A check. It refuses to call again; `--again` re-reads the saved answers.
- `tests/bp03.test.js`: 4 new tests.
- `README.md`: the note on calls now mentions the 60-day lookback; answers take 5 to 15 seconds.
- `docs/DECISIONS.md`: two `[BP-03]` lines. `docs/HANDOFF.md` is updated.
- `scripts/smoke-ioda.mjs` uses `eventsUrl`, so it would now ask for the lookback too. It is not run again (it refuses after its BP-01 calls).
- No visible wording changed.

## Tests

`npm run verify` is green: ESLint clean, 59 of 59 tests pass.

| Round's test | Test name | Result |
|---|---|---|
| 1 | the events URL asks IODA to look back 60 days (extendWindow=5184000), for both windows | Pass (failed before the code change, as expected) |
| | keeps the window itself unchanged (24 hours is still 86,400 s) | Pass |
| 2, 3, 4 | One-call branch only | Not written: that branch was not built |
| 5 | the list shows the real start, weeks before the window | Pass |
| 5 | the detail panel shows the real start, weeks before the window | Pass |
| 6 | All BP-00 to BP-02 tests (55) | Pass. None needed changing: none assumed one call, because this branch keeps the second call. |

Test 5 passed before any code change too. The page has always shown the start IODA gives it. The missing or late starts came from IODA's default lookback in the request, which test 1 covers.

## Deliberate break

`&extendWindow=${LOOKBACK_S}` removed from `eventsUrl` in `src/lib/ioda.js`, then `npx vitest run`:

```
 FAIL  tests/bp03.test.js > the 60-day lookback > the events URL asks IODA to look back 60 days (extendWindow=5184000)
      Tests  1 failed | 58 passed (59)
```

Restored from a copy: `Tests  59 passed (59)`.

## IODA calls: 5 of 5

| # | By | What | Result |
|---|---|---|---|
| 1 | `check-lookback.mjs` | 24 hours, default lookback | 200, 8.1 KB, 6.4 s |
| 2 | `check-lookback.mjs` | 24 hours, 60-day lookback | 200, 9.2 KB, 9.6 s |
| 3 | `check-lookback.mjs` | 7 days, 60-day lookback | 200, 26.2 KB, 12.2 s |
| 4 | the page, one real load in Chrome (localhost) | 24 hours, 60-day lookback | 200, `Access-Control-Allow-Origin: http://localhost:8080` |
| 5 | the same page load | 7 days, 60-day lookback, for the quiet line's count | 200 |

Calls 1 to 3 started at least 2.1 seconds after the previous one ended. Calls 4 and 5 started 10 seconds apart, 96 seconds after call 3. The log is in `local-data/bp03/calls.json` (gitignored). No call failed.

The 60-day lookback made the 24-hour answer slower: 9.6 s instead of 6.4 s in the check, and the page's first answer took 10.0 s (BP-02's took 4.6 s). That is one pair of calls, not a measurement.

## Looking at it

Chrome (headless, driven by playwright-core). Saved BP-03 answers (call 2 as the 24-hour answer, call 3 as the 7-day answer), with every IODA request answered locally, except the one real page load above. Screenshots of this page only, in `screenshots/` (gitignored).

| Check | Result |
|---|---|
| The page's requests | Every one carried `extendWindow=5184000` (5 of 5 on saved answers, 2 of 2 live) |
| 24-hour view | 0 outages, 34 countries with one signal only (29 in BP-02's saved answer; the extra ones are the long-running events) |
| Quiet line | "Quiet in the last 24 hours: no country where two signals agree. Last 7 days: 4 countries had an outage." with the button, on saved and on live data |
| 7-day switch (by the button) | 4 outage countries on the map, 62 with one signal only. No new request. Focus on the summary line. Its own "Checked at" time. |
| Long-running event | Armenia, Routing, list and detail panel: "Started 8 Oct, 18:20 CEST. Ongoing." (16:20 UTC; Berlin was on summer time on 8 October). Live: Tajikistan "17 Nov, 14:25 CET, Ongoing" in the 24-hour list. |
| Wide layout (1400 px and 1100 px) | Unchanged from BP-02: map 61.7% and 60.7% of the screen, the list scrolls in its own column |
| Phone at 390 px | No sideways scroll (page width 390) |
| Error state (requests made to fail) | "IODA did not answer. Try again in a few minutes.", no quiet line, no colours, empty list |
| Console errors, outside requests | None |

## DRAFT wording

None. No visible wording was added or changed in this round. The line-1-fail sentence was not needed.

## Slips, said plainly

1. **The comparison rules for lines 2 to 4 are mine.** The round did not say how to match "the same event" across answers or which times to filter by, so I wrote those rules into the pass bar and pushed it before the first call. The line 4 failure follows from one of them ("the 24 hours before its `until`"), which is the round's own wording.
2. **The page does not wait 2 seconds between its own two calls.** It asks for 7 days as soon as the 24-hour answer arrives. Here they were 10 seconds apart because the first answer took 10 seconds. If IODA ever answered in under 2 seconds, the two calls could be closer than this round's 2-second rule. That rule is for our test calls, not the live page, but the reviewer may want the page to follow it too.
3. **All 5 calls are used.** Any further live check in this round would go over the limit.

## Recommended next step

Build the one-call design: a single 7-day call with the 60-day lookback, filtered to 24 hours in `src/lib/events.js`. Line 4 failed only because the two test calls were 12 seconds apart. Filtered to the same 24 hours, the 7-day answer had exactly the same 39 events as the 24-hour answer. With one call, both views come from one answer, so that edge cannot happen. The page would also make one call per load instead of two, and the 24-hour view would load in about 12 seconds instead of 10 plus a second call. The reviewer decides whether that evidence is enough, or wants a fresh bar that compares both views from one answer.
