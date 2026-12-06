# BP-01 report: first working map (IODA)

Written 2026-12-06 for the reviewer. Branch `bp-01-map`, pushed, not merged. Not deployed.

## What was built

- **The page** (`index.html`, `styles.css`, `src/app.js`): a world map and a list of IODA's country outage detections for the last 24 hours (default) or the last 7 days. Each switch is one IODA call from the browser, with no server and no key.
- **The two-signal rule** (`src/lib/events.js`): a country is "Outage" only when events from 2 different signals overlap in time; otherwise "One signal only". Scores are dropped when the events are read and are never used or shown. The list is sorted by start time, newest first.
- **Map** (`assets/world.svg`, 212 KB): drawn once by `npm run build:map` from Natural Earth 1:50m (world-atlas), Equal Earth, no Antarctica, simplified to 15% of points. 240 shapes, 235 with `data-iso2`. Fills, borders and text colours are exactly the round's.
- **Detail panel**: state, each signal with its one-line explanation and its own times, start, end or ongoing, and "Open this country on IODA" (`https://ioda.inetintel.cc.gatech.edu/country/XX`, the route found in IODA's site code).
- **States**: loading, empty and error (30 s limit; a failed request, a server error and a timeout all show the error, with no coloured countries). The map and list are cleared before every call, so old data is never shown as new.
- **Times** in the visitor's time zone with its label, and "Checked at …" from when the answer arrived.
- **Credits** in the footer, exactly as written in the round; licences in `assets/licences/`.
- **No outside loads**: a Content-Security-Policy in `index.html` allows only this site and IODA's API, and test 15 checks the source files.
- `README.md` has the target under "What it is" (DRAFT), plus how to run it and credits. `docs/DECISIONS.md` has the six `[BP-01]` decisions.

Commits: a13b584 (round file, decisions, target), 6f25a02 (tests first, failing because there was no code yet), 5d476a5 (page and map), then the last commit with the fixes from the browser check, the smoke script and this report.

## Judgement calls the round did not spell out (please review)

1. **An outage row's times are the period when the signals agreed.** First I used the earliest start and latest end of all the country's events. The browser check then showed Mali and French Polynesia (7 days) as "Outage … Ongoing", although only one signal was still down; the second had ended days earlier. Now an outage row starts when 2 signals first overlap and ends when the last overlap ends. "Ongoing" means they still agree. The detail panel says "Signals agreed from … They stopped agreeing at …" and still lists each signal's own times. One-signal rows still span all their events. Two tests cover this.
2. **Clicking a shape with no country code** (Kosovo, for example) says the data cannot be shown on that shape, never "Nothing detected". Kosovo can be in the list while its shape has no code.
3. **Clicking the window already shown does nothing**, unless the last call failed (then it asks again). This keeps a stray click from costing a call.
4. **Extra files:** `src/lib/ioda.js` (the call, its URL and the 30 s limit, testable with a fake fetch) and `scripts/build-iso.mjs` (generates `src/lib/iso.js` from i18n-iso-countries, MIT, 250 codes).
5. **Dev dependencies added:** d3-geo, topojson-client, topojson-simplify, world-atlas (all ISC), i18n-iso-countries (MIT), and playwright-core, used with the installed Google Chrome for the browser check. Nothing downloaded a browser, and nothing loads in the page.

## Tests

`npm run verify` is green: ESLint clean, 37 of 37 tests pass (14 from BP-00, 23 new). The 15 the round asked for, in its numbering:

| # | Test name | Result |
|---|---|---|
| 1 | two different signals that overlap in time make an outage | Pass |
| 2 | two signals that do not overlap in time are one signal only | Pass |
| 3 | telescope-only never marks an outage | Pass |
| 4 | two events from the same signal still count as one signal | Pass |
| 5 | is ongoing when the end is within 30 minutes of the answer time | Pass |
| 6 | is sorted by start time, newest first, never by score | Pass |
| 7 | rendered HTML never contains a score number or the word "score" | Pass |
| 8 | rendered HTML never contains people, users affected or a population figure | Pass |
| 9 | a country with no map shape still appears in the list | Pass |
| 10 | formats local time with the zone label for a fixed time zone (Berlin "CET", Kolkata "GMT+5:30", UTC) | Pass |
| 11 | error and timeout give the error message and no coloured countries | Pass |
| 12 | no events give the empty message | Pass |
| 13 | the footer has the IODA credit line exactly, and the Natural Earth line | Pass |
| 14 | every data-iso2 in assets/world.svg is a two-letter code from src/lib/iso.js | Pass |
| 15 | the page loads nothing from other sites except IODA | Pass |

Also new, all passing: signals that only touch end to start do not overlap; the two outage-times tests; signals shown by plain names (unknown ones by IODA name); a shape with no country code never claims nothing was detected; names from IODA are escaped; a good answer is read with IODA's answer time; the loading message.

Note on test 10: for India the browser's own label is "GMT+5:30", not "IST". The test expects what the page really shows.

## Deliberate break

`SIGNALS_NEEDED` in `src/lib/events.js` set from 2 to 1 (one signal is enough), then `npx vitest run` on the final code:

```
 FAIL  tests/page.test.js > the two-signal rule > two signals that do not overlap in time are one signal only
 FAIL  tests/page.test.js > the two-signal rule > signals that only touch end to start do not overlap
 FAIL  tests/page.test.js > the two-signal rule > telescope-only never marks an outage
 FAIL  tests/page.test.js > the two-signal rule > two events from the same signal still count as one signal
 FAIL  tests/page.test.js > outage times > an outage row runs only while two signals agree, and is ongoing only if they still do
      Tests  5 failed | 32 passed (37)
```

Set back to 2: `Tests  37 passed (37)`.

## Smoke check (`npm run smoke`)

Called at 06:10 UTC. Counts after the final rule:

| | Last 24 hours | Last 7 days |
|---|---|---|
| Answer | HTTP 200, 8.1 KB, 7.7 s | HTTP 200, 25.3 KB, 8.6 s |
| Events | 34 | 112 |
| Events skipped (no country, no signal, bad time) | 0 | 0 |
| Countries | 29 | 62 |
| Outage (2 signals agree) | 0 | 4 |
| One signal only | 29 | 58 |
| Ongoing countries | 23 (0 outages) | 22 (0 outages) |
| Events per signal | Routing 14, Telescope 13, Google traffic 4, Active probing 3 | Routing 54, Google traffic 22, Telescope 18, Active probing 18 |
| Codes with no map shape | TV | XK, TV |

The 4 outages in 7 days were French Polynesia, Burkina Faso, Saint Kitts and Nevis, and Mali. No datasource other than the four in the round's table appeared. Every event had `status` 0.

## IODA calls: 4 of 5

| # | By | What | Result |
|---|---|---|---|
| 1 | `scripts/smoke-ioda.mjs` | events, last 24 hours | 200 |
| 2 | `scripts/smoke-ioda.mjs` | events, last 7 days | 200 |
| 3 | the page, browser check | page load (24 hours) | 200, 5.0 s |
| 4 | the page, browser check | switch to 7 days | 200, 5.5 s |

Calls 3 and 4 were made by the page itself, as the "Look at it" step requires, not by `smoke-ioda.mjs`. I counted them towards the 5. IODA answered the browser with `Access-Control-Allow-Origin: http://localhost:8080`. All later browser checks used the saved answers, with every IODA request answered locally (0 calls). Every call is logged in `local-data/bp01/calls.json` (gitignored).

## Looking at it

The page was checked in Google Chrome (headless, driven by playwright-core). Screenshots of this page only are in `screenshots/` (gitignored).

- **Worked:** map colours, the list, the detail panel from a map click (Chad, 24 hours) and from a list click (Mali and French Polynesia, 7 days), the selected-country outline, Escape to close, the 7-day switch (loading message shown, list and map cleared while waiting), the error state (request made to fail: error message, no colours), times in Berlin and Kolkata, and the phone width (390 px).
- **Found and fixed:** outage rows read as "ongoing" when only one signal was still down (judgement call 1); the phone page was 566 px wide; words broke mid-word in the phone list ("Telescop e"); the list caption was squeezed on phones; the desktop time columns ran to the edge. On phones each list row is now a small labelled card.
- **Still looks odd, not fixed:**
  - The default view (last 24 hours) had no orange at all, only grey "one signal only" countries. On a typical day the first thing a visitor sees may be a grey map.
  - The 24-hour list includes events that started long before the window, such as telescope events since 22 November. IODA returns every event active during the window (its default `extendWindow` is 14 days), so they are correct but surprising under "Last 24 hours".
  - IODA's country names are shown as IODA gives them: "Swaziland", "Macedonia", "Cote D Ivoire", "Lao Peoples Democratic Republic", "Saint Kitts And Nevis".
  - The map is small next to a long list on wide screens.
  - A map shape cannot be reached with the keyboard; the list is the keyboard and screen-reader path, as the round intends.
- **Map at a glance:** the three fills differ clearly in lightness, so the map works without colour.

## Anything odd in the data

- **Shapes with no clear code** (drawn, never coloured): Somaliland, Kosovo, N. Cyprus, Indian Ocean Ter., Siachen Glacier. IODA reports Kosovo as `XK` (7 days), so mapping that shape to XK would be a small, safe fix if the reviewer agrees.
- **Codes IODA used with no map shape:** TV (Tuvalu, too small for the 1:50m map) and XK (above). Both still appear in the list, marked "(not on the map)".
- **The 7-day answer at 06:10 UTC held the same 112 events as BP-00's at 04:15 UTC.** No event started in those two hours. The 25 still-running events had grown, and each now ends exactly at IODA's answer time. That supports the 30-minute "ongoing" rule: a running event's end is the answer time.
- **Telescope-only countries dominate the one-signal list:** 13 of 58 in 7 days, many from the same minute on 22 November, as BP-00 found. The two-signal rule keeps them grey.

## Slips, said plainly

1. **In BP-00 I printed Rail Pulse's key line** (the map-tile key in its `app.js`) to my session output while reading its front-end code. It went into no file: I checked this repository by file names only, and the only match for the map provider's name is the words "CARTO dark tiles" in the BP-00 report. I have not repeated the line anywhere.
2. My first test file had a quote typo that stopped it from loading. It was fixed before the tests-first commit, so that commit fails only because there was no code.
3. My first browser check clicked the middle of each shape's bounding box. For France that point lands on another country (Burkina Faso), so those two map-click results were wrong. I redid the clicks on the shapes themselves, using saved answers.
4. Calls 3 and 4 came from the page, not from `smoke-ioda.mjs` (see above).

## DRAFT wording

All new visible wording, every line DRAFT:

| Where | Wording |
|---|---|
| Title | Blackout Pulse |
| Subtitle | Where the internet is down right now, as detected by IODA. |
| Window switch | Last 24 hours · Last 7 days |
| Legend | Outage: 2 or more signals agree · One signal only · Nothing detected |
| Under the map | These are IODA's automatic detections, not confirmed outages. A country is marked as an outage only when at least two of IODA's signals agree. |
| Summary under the map | Last 7 days: 4 countries with an outage, 58 countries with one signal only. (window label and counts vary; "country" when 1) |
| Checked at | Checked at 6 Dec, 07:11 CET. IODA reports times in UTC. |
| Loading | Asking IODA… this can take up to 30 seconds. |
| Empty | IODA reports no outages in this window. |
| Error | IODA did not answer. Try again in a few minutes. |
| Map did not load | The map could not be loaded. The list still shows every country. |
| Map description (screen readers) | World map of IODA's outage detections. The list beside it has the same information. |
| List caption | Countries where IODA detected something, newest start first |
| List columns | Country · State · Signals · Started · Ended |
| List states | Outage · One signal only |
| List end | Ongoing |
| List note | (not on the map) |
| Detail, outage | Signals agreed from {time}. They still agree: ongoing. / They stopped agreeing at {time}. |
| Detail, one signal | Started {time}. Ongoing. / Started {time}. Ended {time}. |
| Detail, two signals apart | More than one signal dropped, but not at the same time. |
| Detail heading | Signals that dropped |
| Detail signal times | {time} to {time} / {time} to Ongoing |
| Detail link | Open this country on IODA |
| Detail, nothing found | Nothing detected. IODA reports nothing for this country in this window. |
| Detail, no code | This shape has no country code, so IODA's data cannot be shown on it. The list has every country IODA reported. |
| Close button | Close (screen readers: Close details) |
| Signal names | Routing · Active probing · Telescope · Google traffic |
| Signal explanations | As in the round's table, unchanged |
| Footer | Outage data: IODA, Georgia Tech. Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved. |
| Footer | Map: Natural Earth (public domain). Drawn when the site is built with d3-geo, topojson-client and topojson-simplify, from the world-atlas package (all ISC licence). |
| Page description (search and links) | Where the internet is down right now, as detected by IODA. |
| README | "What it is" (the round's text), "Run it on your computer", "Data and credits" |

## Recommended next step

The owner looks at the page locally (`python3 -m http.server 8080`, then http://localhost:8080) and decides two things before GitHub Pages is turned on: whether the default window stays at 24 hours, which today shows no outage at all, or becomes 7 days; and whether the outage-period rule in judgement call 1 is right.
