# Handoff

Last updated 2026-12-06, end of round BP-01.

## Where things stand
- Repository: https://github.com/kashyap1551/blackout-pulse. `main` holds BP-00 (merged). Round BP-01 is on the branch `bp-01-map`, pushed, not merged. The reviewer opens the pull request.
- The page works on this machine: a world map and a list of IODA's country outage detections, with the two-signal rule, a detail panel, a 24-hour / 7-day switch, loading, empty and error states, and IODA's copyright credit. Report: [rounds/BP-01-report.md](rounds/BP-01-report.md).
- Not deployed. GitHub Pages needs the owner's yes after review.
- IODA calls used in BP-01: 4 of 5 (2 by the smoke script, 2 by the page during the browser check).

## What is in the repository
- `index.html`, `styles.css`, `src/app.js`: the page. Glue only in `app.js`.
- `src/lib/events.js`: IODA events to one row per country, the two-signal rule, "ongoing" (end within 30 minutes of IODA's answer time).
- `src/lib/render.js`: HTML strings for the list, detail panel, legend and messages. All visible wording is DRAFT.
- `src/lib/time.js`, `src/lib/ioda.js` (the one call, with a 30 s limit), `src/lib/iso.js` (generated code table).
- `assets/world.svg`: the map, drawn by `npm run build:map` (Natural Earth 1:50m, Equal Earth, no Antarctica, simplified to about 210 KB). `assets/licences/`: licences of the map data and tools.
- `scripts/smoke-ioda.mjs` (`npm run smoke`): the only script that calls IODA this round. It refuses to call again; `npm run smoke -- --again` re-reads the saved answers.
- `scripts/day0-ioda.mjs`: BP-00's script, kept as a record.
- `tests/`: 37 unit tests (Vitest). `tests/no-network.js` makes any `fetch` in a test fail.

## Local only (gitignored)
- `local-data/bp01/`: the two raw smoke answers and `calls.json`, the log of every IODA call in BP-01.
- `screenshots/`: browser check pictures of this page only.

## How to work here
- `npm install`, then `npm run verify` (lint and unit tests).
- To look at the page: `python3 -m http.server 8080` in the repository folder, then open http://localhost:8080. Each load and each window switch is one real IODA call.
- `playwright-core` is a dev dependency, used once with the installed Google Chrome for the browser check. There are no Playwright tests in the repository yet.
- Commit email: 257561071+kashyap1551@users.noreply.github.com (set in this repository's git config). Messages start with the round id.
- Read `CLAUDE.md` first.
