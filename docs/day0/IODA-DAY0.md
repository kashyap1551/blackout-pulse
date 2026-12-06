# IODA Day 0: can IODA feed Blackout Pulse for free?

Round BP-00. Status: pass bar fixed, no data call made yet.

IODA (Internet Outage Detection and Analysis) is run by the Internet Intelligence Research Lab at Georgia Tech. It began at CAIDA, UC San Diego.

## 1. What IODA's own documentation says

Read on 2026-12-06 from three sources:
- The API documentation page https://api.ioda.inetintel.cc.gatech.edu/v2/. It is a Swagger page and carries its full OpenAPI 3.0.0 description inside the HTML ("IODA HTTP API", version 2.0.0, "Data and metadata API for IODA project.").
- The IODA website https://ioda.inetintel.cc.gatech.edu/. It is drawn in the browser, so its text was read from its JavaScript bundle.
- The API's source repository https://github.com/InetIntel/ioda-api (its LICENSE file).

No data endpoint was called for this section.

| Question | What the documentation says |
|---|---|
| Base address | `https://api.ioda.inetintel.cc.gatech.edu/v2/`. Every path in the description starts with `/v2/`. |
| Key needed? | No key or account is described. The OpenAPI description declares no security scheme. |
| Rate limits | None stated anywhere in the API description or on the website. Alerts and events docs "highly recommend that users use the available filter parameters to limit the number of results". The website's dashboard says it "limits the data to 60 days". That limit is the dashboard's; the API docs do not state it. |
| Terms of use | No terms of use, acceptable-use page or data licence found on the website or in the API description. The only licence found is for the API's software, not its data: "Permission to copy, modify, and distribute this software and its documentation for academic research and education purposes, without fee ... Permission to make use of this software for other than academic research and education purposes may be obtained by contacting" UC San Diego's and Georgia Tech's licensing offices. |
| How to credit | Not stated. The website credits funders (US Department of Homeland Security S&T contracts and, for the original platform, NSF). Every API answer has a `copyright` field (from the `Envelope` schema); what it says is read at the first data call. |
| CORS / browser use | Not stated. Checked at the data calls. |

### Endpoints

All take `from` and `until` as Unix time in seconds (both required). `entityType` is one of `continent`, `country`, `region`, `geoasn`, `asn`. `entityCode` is for example `US`, and takes several codes separated by commas.

- **(a) Outage events:** `GET /v2/outages/events?entityType=country&from=…&until=…`. "An outage event is an instance of a macroscopic Internet outage affecting the edge of the network", in the Common Outage Data Format. Optional: `entityCode`, `includeAlerts`, `format` (`codf` or `ioda`), `limit`, `page`, `orderBy`, `overall` (merge events across data sources), `ignoreMethods`, `extendWindow` (default 1,209,600 s, 14 days).
- **(a) Outage alerts:** `GET /v2/outages/alerts?entityType=country&from=…&until=…`. Raw alerts, "a significant drop (or subsequent increase) in the timeseries of an IODA data source". The docs say most users want events, which are alerts with "some sources of noise" removed. Optional: `datasource` (`bgp`, `ping-slash24`, `gtr`, `merit-nt`), `limit`, `page`, `ignoreMethods`, `extendWindow` (default 0).
- **(a) Outage summary:** `GET /v2/outages/summary?entityType=country&from=…&until=…`. One row per entity with an overall score: overlapping events from different sources are merged, a merged event's score is "the multiplication of all the scores of the overlapping events", and the overall score is "the sum of the scores for all merged events".
- **(b) Signals by country:** `GET /v2/signals/raw/country/{code}?from=…&until=…`. Optional `datasource`: `bgp` (BGP), `ping-slash24` (active probing), `merit-nt` (Merit network telescope), plus `gtr`, `gtr-norm`, `gtr-sarima` (Google Transparency Report), `mozilla`, `ping-slash24-latency`, `ping-slash24-loss` and two upstream-delay signals. Optional `maxPoints`: "Maximum number of points per time-series". No maximum time range is stated.
- **Entity lookup:** `GET /v2/entities/query?entityType=country`.

### How IODA describes its data sources (from `/v2/datasources/` docs)

- **BGP:** every 5 minutes, the number of routed prefixes that more than 50% of full-feed Route Views and RIPE RIS peers see, per country, region and network.
- **Active probing:** a version of the Trinocular method. About 4.2 million /24 address blocks are probed at least every 10 minutes from 20 probers at Georgia Tech. The signal is the number of /24 blocks marked "up".
- **Network telescope:** unsolicited traffic reaching the Merit Network Telescope, counted as unique source addresses per minute, located by IPinfo.

## 2. The pass bar (fixed before the first data call)

The four lines are the round's own. Under each is how it will be judged, decided now, before any answer is seen.

1. **With no key, one free endpoint gives country-level outage events or alerts for the last 7 days.**
   Pass if one GET to `/v2/outages/events` (or `/v2/outages/alerts`) with `entityType=country`, `from` = now minus 7 days and `until` = now, sent with no key, cookie or account, returns HTTP 200 with a list of events, each naming its country and its start time and duration or end time.

2. **With no key, a country's signals come back as a time series with at least 4 weeks of history, so "normal" can be computed by us.**
   Pass if, for each of the 6 countries, one GET to `/v2/signals/raw/country/{code}` with `from` = now minus 35 days, sent with no key, returns HTTP 200 with `bgp` and `ping-slash24` series whose first point is at or before now minus 28 days, with a stated time step. A missing `merit-nt` series is reported but does not fail the line on its own. Gaps (empty points) are reported as a share of all points.

3. **Either a browser page can call it directly (check the CORS headers), or a nightly GitHub Action can fetch everything a world view needs in under 10 minutes within the stated limits.**
   Every call sends `Origin: https://kashyap1551.github.io` and no other header a browser could not send.
   (a) Browser: pass if every data answer has `Access-Control-Allow-Origin` set to `*` or to that origin.
   (b) Nightly job: pass if (calls a world view needs) × (median measured call time + 2 s gap) is under 10 minutes, with no stated limit broken. A world view needs one events call plus signals for every country in `/v2/entities/query?entityType=country`, grouped several countries per call if comma-separated codes work.
   The line passes if (a) or (b) passes.

4. **The terms allow showing the data on a public page with credit.**
   Pass only if IODA's own published words (a terms page, the API documentation, or the `copyright` field in its API answers) allow showing the data on a public page with credit, or if IODA has said so in writing. Silence is not a pass. The software licence above covers the API's code, not its data, so it does not decide this line on its own, but it is reported.

If any line fails: stop, report which one, and say what Cloudflare Radar would change. Build nothing else (no PRD).

## 3. The calls (planned)

Made only by `scripts/day0-ioda.mjs`. At most 60 in total, at least 2 seconds apart, with the user agent `BlackoutPulse-Day0/0.1 (+https://github.com/kashyap1551/blackout-pulse)`. Trimmed answers go to `local-data/day0/` (gitignored).

1. Events, all countries, last 7 days.
2. Alerts, all countries, last 7 days.
3. Summary, all countries, last 7 days.
4. Country list (`/v2/entities/query?entityType=country`), to size a world view.
5. to 10. Signals for 6 countries, last 35 days: the 3 countries with the highest summed event score in call 1 (leaving out the next three), then the United States, India and Germany.
11. Signals for the same 6 countries in one call (comma-separated codes), to test grouping.
12. Signals for one country over the last 90 days, to see whether history is cut off.

Planned total: 12 calls.

## 4. Results

Not yet run.
