# BP-00 report: repository and the Day 0 data test

Written 2026-12-06 for the reviewer. Branch `bp-00-day0`, pushed, not merged.

## Result: the pass bar is not met. Line 4 (terms) fails.

The pass bar was committed in 752d889 before the first data call, and pushed before the calls were made.

| Line | Result | Numbers |
|---|---|---|
| 1. Country events for 7 days, no key | Pass | HTTP 200 with no key. 112 events in 62 countries, all with start and duration. 25.9 KB (3.7 KB gzipped), 11.4 s. |
| 2. Signals with 4+ weeks of history, no key | Pass | All 6 countries (NL, SE, RU, US, IN, DE) returned BGP (5 min), active probing (10 min) and telescope (5 min) from 35 days back. Germany also returned 90 days. Each answer is about 2.4 MB and takes about 7 s. 10.5–12.9% of points are empty because of IODA-wide gaps (84 h and 19 h for BGP, 88 h for probing, from 26 Nov). |
| 3. Browser or nightly job | Pass by browser only | All 11 answers that worked had `Access-Control-Allow-Origin` echoing our origin. A nightly world view fails the 10-minute limit: 254 calls in about 39 minutes. Grouping 6 countries into one call failed (HTTP 503 after 30 s, with no CORS header). |
| 4. Terms allow a public page with credit | **Fail** | No data terms, licence or credit wording published anywhere. Every answer says "This data is Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." The only published licence (for the API's software) covers "academic research and education purposes". |

As the round says, I stopped there: **no PRD was written** and nothing else was built. Section 8 of the Day 0 report says what Cloudflare Radar would change. In short: its data is reported to be CC BY-NC 4.0, which would pass line 4 for a non-commercial page (I could not read Radar's page directly: it refused automated reading). But it needs a token hidden behind a tiny server or a scheduled GitHub Action, and it shows one company's view of its own traffic.

Full evidence: [docs/day0/IODA-DAY0.md](../day0/IODA-DAY0.md).

## Calls

- **12 data calls** out of the 60 allowed, all from `scripts/day0-ioda.mjs`, each at least 2.1 s after the previous one ended, with the user agent `BlackoutPulse-Day0/0.1 (+https://github.com/kashyap1551/blackout-pulse)`. 11 returned HTTP 200 and 1 returned HTTP 503.
- Reading the documentation took 11 page requests outside that count, 4 of them to the API host, none to a data endpoint.
- Trimmed answers are in `local-data/day0/` (gitignored, about 22 MB). Nothing raw was committed.

## Findings worth knowing whatever the source

- **The rule fixed in advance picked telescope artefacts.** The 3 "outage" countries with the highest IODA event scores (Netherlands, Sweden, Russia) all had telescope-only events that started at the same minute on 22 Nov, alongside Singapore, while BGP and probing in those countries read 99–100% of normal. Ranking by IODA's score alone would put these at the top of a world map. These are IODA's claims, not ours.
- **IODA's summary scores are not readable figures** (for example 996,705,711 for French Polynesia). They could rank countries, but should never be shown as a figure.
- **The two "normal" rules agree for BGP and probing (within 1%) and disagree on the telescope.** The Netherlands telescope reads 0.05 of normal by "same time of week, last 4 weeks" and 0.85 by "median of the last 7 days", because a 2-week drop has already become the 7-day normal.
- **A "people affected" number would not be honest as one figure.** It multiplies a measured share of address blocks by an assumption that users are spread evenly across them. The proposal (not a decision) is to show the country's internet-user count only as context, never multiplied.

## Rail Pulse: how it is built and what we reuse

Read: its README, `docs/PRD.md`, `index.html`, `style.css` and `app.js` (status line, refresh and stale-data code). Its decisions file and opportunity assessment were listed, not read in full.

How it is built:
- Plain HTML, CSS and JavaScript in three files, Leaflet 1.9.4 from unpkg with integrity hashes, CARTO dark tiles, hosted on GitHub Pages. No framework, build step or npm packages. Its one-off data script uses Node's built-in modules only.
- **Status line:** "Right now: 81% on time · 12% 1–4 min late · 7% 5+ min late" at the top of the panel, with a thin bar. All three bands are always shown so they add up. Under 20 trains it shows counts, not percentages. A note under it says what is counted and what is left out. It is an `aria-live` region.
- **Stale data:** a failed refresh keeps the last data on screen and shows "Couldn't load data, retrying…". A separate warning appears when the newest report in the data is over 2 minutes old, even if the request worked (judged by the viewer's clock). Requests never overlap, time out after 10 s, and pause while the tab is hidden. In-page counters (`railPulseHealth()`) track refreshes, failures and the longest gap without fresh data, with nothing stored or sent.
- **Tests:** none automated. Its README lists manual browser checks (desktop and phone sizes, status line at 1, 8, 19, 20 and 23 trains, tap targets, fallbacks) and accuracy checks of its route data.

What we reuse:
- The look: the teal-black design tokens, near-black glass panel and the green, amber and red reserved for status.
- The layout: full-screen map, a panel with the status line at the top, a detail panel, credits always visible on the map.
- The honest-number rules: all bands shown so they add up, counts instead of percentages for small samples, a note saying what is counted.
- The stale-data pattern: keep last data, "retrying" note, a separate "data is old" warning based on the data's own time, no overlapping requests, pause when hidden, in-memory health counters.
- No accounts, cookies or analytics; link-preview tags; docs split into PRD and decisions.

What is different here: Blackout Pulse uses npm for development tools only (ESLint, Vitest, later Playwright), so it can have automated tests that Rail Pulse lacks. The page itself can stay build-free.

## Repository setup (part A)

- `git init -b main`; commit email confirmed as the noreply address (set in this repository's config, with the same author name as Rail Pulse's commits). "BP-00: start" pushed to `main`; all later work is on `bp-00-day0`.
- `.gitignore` covers `node_modules/`, `.env*`, `local-data/`, test output (`coverage/`, `test-results/`, `playwright-report/`, `blob-report/`) and `screenshots/`.
- `npm run verify` runs ESLint and then Vitest (14 unit tests of the Day 0 helpers): green. No TypeScript, so there is no type step. Playwright is deferred until there is a page. Tests cannot call the network: `tests/no-network.js` replaces `fetch` with one that throws.

## Open questions for the reviewer

1. **The main one:** ask IODA for written permission (what to send and who sends it is the owner's call), or run a Cloudflare Radar Day 0 with its own pass bar? Or both?
2. If IODA says yes: what credit wording do they want, and does "All Rights Reserved" in each answer need a matching line on the page?
3. Should a country count as "down" on a single source? Telescope-only events dominated this week's scores. Requiring BGP or probing to agree would have dropped all of the top 11.
4. "Normal": option A (same time of week, 4 weeks) or option B (7-day median)? Both have weaknesses (section 6 of the Day 0 report).
5. Do you agree with no "people affected" figure in version 1?
6. Not tested: whether `datasource=` and `maxPoints=` make a signals answer small and fast enough for a browser (today 2.4 MB and about 7 s per country). The events call alone took 11 s.
7. The 3 alert samples saved were all Google-signal alerts, so IODA's exact thresholds for BGP, probing and telescope are not recorded. One more alerts call with `datasource=bgp` would show them.

## New wording (DRAFT)

No page wording was written this round, because there is no page. The only new user-facing sentence is the example in section 7 of the Day 0 report, marked as a proposal: "IODA sees 40% fewer address blocks answering than normal. About 50 million people use the internet in this country (ITU, year)." (DRAFT, example numbers.)
