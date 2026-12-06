# Blackout Pulse

## What it is

*DRAFT*

> Blackout Pulse shows where the internet is down around the world right now. It uses IODA, a research project at Georgia Tech that watches every country's internet in three independent ways. A country is marked only when at least two of those signals agree, so one noisy signal never paints a country red. Click any country to see which signals dropped, when it started, and whether it is still going. Free, no sign-up, no tracking.

## Run it on your computer

Plain HTML, CSS and JavaScript: no build step for the page. Serve the folder and open it:

```
python3 -m http.server 8080
```

Then open http://localhost:8080. Opening `index.html` as a file does not work (the map is loaded from `assets/world.svg`).

Run `npm run stamp` before committing page changes: it writes the release version into every file address, so returning visitors get all of a new release, never a mix of old and new files. A test fails if you forget.

One call per visit: the page asks IODA once for the last 7 days and builds the 24-hour view, the 7-day view and the quiet line from that one answer. Switching windows makes no new call; after 5 minutes, the next switch asks again. The call asks IODA to look back 60 days (`extendWindow`), so outages that began weeks ago and are still going are shown, with their real start. An answer takes 5 to 15 seconds.

Live at https://kashyap1551.github.io/blackout-pulse/ (GitHub Pages publishes `main`). GitHub Actions runs `npm run verify` on every push and pull request.

For development: `npm install`, then `npm run verify` (lint and unit tests; tests never call the network). `npm run build:iso` regenerates the code and country-name tables; `npm run build:map` redraws `assets/world.svg`.

## Data and credits

- Outage data: IODA, Georgia Tech. Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved. IODA publishes no data licence; see `docs/DECISIONS.md`.
- Map: Natural Earth (public domain), through the world-atlas package, drawn at build time with d3-geo, topojson-client and topojson-simplify (all ISC licence). Licences are in `assets/licences/`.
