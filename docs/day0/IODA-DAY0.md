# IODA Day 0: can IODA feed Blackout Pulse for free?

Round BP-00. Status: **pass bar not met (line 4 fails).** The pass bar was fixed and committed (752d889) before any data call. The calls were made on 2026-12-06 at 04:15–04:17 UTC.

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

## 4. Result: line 4 fails, so we stop here

| Line | Result | Evidence |
|---|---|---|
| 1. Country events, 7 days, no key | **Pass** | Call 1 returned HTTP 200 with no key: 112 country-level events in 62 countries. All 112 have a start time and a duration. The default page size is 500, so the list is complete. |
| 2. Signals with at least 4 weeks of history, no key | **Pass** | Calls 5 to 10 returned HTTP 200 for all 6 countries. Each has `bgp` (5-minute step), `ping-slash24` (10-minute step) and `merit-nt` (5-minute step), each with values from 2026-11-01 04:00 UTC, 35 days back. Call 12 showed 90 days for Germany with no cut-off. Empty points: 10.5% to 12.9% per series (see the gaps below). |
| 3. Browser or nightly job | **Pass, by (a) only** | (a) All 11 answers that worked had `Access-Control-Allow-Origin: https://kashyap1551.github.io`, our test origin echoed back. The request needs no header a browser cannot send. One caution: the 503 error page in call 11 had no CORS header, so in a browser a server error shows up as a CORS failure. (b) fails as measured: 253 countries × (7.2 s median signals call + 2 s gap) is 254 calls in about 39 minutes, over 10. Grouping 6 countries into one call (call 11) failed with HTTP 503 after 30 s. |
| 4. Terms allow a public page with credit | **Fail** | IODA publishes no data terms, no licence and no credit wording on its website or in its API documentation. Every API answer carries this `copyright` field: "This data is Copyright (c) 2021-2025 Georgia Tech Research Corporation. All Rights Reserved." The only licence published (for the API's software) permits use "for academic research and education purposes" and asks everyone else to contact Georgia Tech's licensing office. Nothing published allows a public page. Under the rule fixed before the calls, silence is not a pass. |

**What would turn line 4 into a pass:** a written yes from IODA. For example, an email to the IODA team asking whether a free, non-commercial public page may show their country events and signals with a credit, and what wording they want. That is the owner's decision to make, not this round's.

### Calls, sizes and times

12 data calls in total (limit 60), each started at least 2.1 s after the previous one ended, with the user agent `BlackoutPulse-Day0/0.1 (+https://github.com/kashyap1551/blackout-pulse)`. Sizes are the JSON as received after unzipping; "on the wire" is the gzip size where the server stated it.

| # | Call | HTTP | Size | On the wire | Time |
|---|---|---|---|---|---|
| 1 | Events, all countries, 7 days | 200 | 25.9 KB | 3.7 KB | 11.4 s |
| 2 | Alerts, all countries, 7 days | 200 | 44.7 KB | 3.5 KB | 5.7 s |
| 3 | Summary, all countries, 7 days | 200 | 13.0 KB | 2.7 KB | 9.1 s |
| 4 | Country list | 200 | 26.9 KB | 3.9 KB | 2.5 s |
| 5 | Signals NL, 35 days | 200 | 2.47 MB | not stated | 8.4 s |
| 6 | Signals SE, 35 days | 200 | 2.40 MB | not stated | 7.3 s |
| 7 | Signals RU, 35 days | 200 | 2.56 MB | not stated | 7.6 s |
| 8 | Signals US, 35 days | 200 | 2.53 MB | not stated | 7.1 s |
| 9 | Signals IN, 35 days | 200 | 2.39 MB | not stated | 6.8 s |
| 10 | Signals DE, 35 days | 200 | 2.44 MB | not stated | 6.9 s |
| 11 | Signals, 6 countries in one call | 503 | 0.4 KB | 0.4 KB | 29.6 s |
| 12 | Signals DE, 90 days | 200 | 6.28 MB | not stated | 15.4 s |

Without a `datasource` filter, a signals answer holds 9 series or more (Google, Mozilla, latency and loss as well as the three we want), which is why it is about 2.4 MB. Asking for one source, or using `maxPoints`, would be smaller; that was not tested. No rate-limit headers came back.

Three more things the calls showed:
- **The 3 "outage" countries were picked by the rule fixed in advance** (highest summed event score, leaving out US, IN and DE): the Netherlands, Sweden and Russia. All three are `merit-nt` (network telescope) events that started at the same minute, 2026-11-22 04:11 UTC, and were still running when called, 336 hours later. Singapore's telescope event started at the same minute too. The telescope signal for the Netherlands is at 5% of its level 4 weeks ago, while BGP and active probing for the Netherlands look normal (100% and 99%). This looks like a change in the telescope itself, not 3 national outages. These are IODA's claims, not ours. A page that ranks countries by IODA's score would have put these three on top.
- **IODA's own data has gaps.** For all 6 countries, `bgp` has no values for 84 hours from 2026-11-26 11:55 UTC and again for 19 hours from 2026-11-30 00:25 UTC, and `ping-slash24` has none for 88 hours from 2026-11-26 12:00 UTC. The newest `bgp` point was about 40 minutes old when called; `ping-slash24` was current.
- **Summary scores are not readable numbers.** Scores from different sources are multiplied, giving values such as 996,705,711 for French Polynesia. They can rank countries; they should never be shown as a figure.

## 5. How IODA decides an outage

From the API documentation and the answers:
- IODA watches each data source's time series for a place (country, region or network). An **alert** is "a significant drop (or subsequent increase)" against a history value. The saved Google alerts were "critical" when the value was below 0.8 times the history value (`"condition": "< 0.8"`, method `sarima`, a seasonal forecast). The answers name the method for BGP, active probing and telescope events as `median` (compared with a moving median of recent history). Their exact thresholds were not in the 3 alert samples saved, and the documentation does not state them.
- An **event** groups alerts into one outage with a start, a duration and a score, with "some sources of noise" removed. Events are per data source unless `overall=true` merges them.
- The **summary** merges overlapping events from different sources for each place and multiplies their scores.

Of the 112 events in the last 7 days, 54 came from BGP, 22 from Google, 18 from active probing and 18 from the telescope. The median event lasted 2.2 hours.

## 6. How we could define "normal" (two options)

Both were tried on the latest point of each of the 18 series (6 countries × 3 sources). The ratio is "now ÷ normal".

**Option A: same time of week, median of the previous 4 weeks.** The normal for Tuesday 14:00 is the median of the 4 previous Tuesdays at 14:00.
- Keeps daily and weekly rhythms (the telescope and probing signals rise and fall with the day).
- Weaknesses: it needs 4 clean weeks, and IODA's own gaps remove weeks. Today every series found only 3 of its 4 weeks, because one week back fell in the 26–29 November gap. A lasting change in how IODA measures (such as the telescope drop on 22 November) reads as an outage for up to 4 weeks. Holidays and slow growth shift it.
- Example: Netherlands telescope now 63, normal 1,344, ratio 0.05.

**Option B: median of every point in the previous 7 days.**
- Simple, and closest to IODA's own "median" method.
- Weaknesses: a long outage becomes the new normal. The Netherlands telescope reads 0.85 of normal under B but 0.05 under A, because two weeks of low values now fill the 7-day window. It ignores the day/night cycle, so night-time dips can look like outages.
- Example: Germany telescope now 385, normal 346, ratio 1.11 under B, but 0.39 under A.

For BGP and active probing the two options agree within 1% in all 12 series. They disagree only on the telescope, the noisiest source. Not decided here: this is for the reviewer.

## 7. A "how many people" number: what it would need

IODA counts things, not people: routed address blocks (BGP), /24 address blocks that answer pings (active probing, IPv4 only) and unique source addresses (telescope). To say "about N people are affected" we would need:
1. Internet users per country from a public source, such as the ITU's "individuals using the Internet" share times population, published through the World Bank as indicator IT.NET.USER.ZS (to be checked: licence and latest year per country).
2. An assumption that users are spread evenly across address blocks. This is not true: mobile networks put many users behind few addresses, and many blocks are servers with no users. IPv6-only users are invisible to active probing.

**Would it be honest?** Not as one number. "40% fewer address blocks answering × 50 million internet users = 20 million people offline" multiplies a measured share by an assumption with unknown error.

**Proposal, not a decision:** in version 1, show no "people affected" figure. If people count is wanted, show the country's internet-user count as context beside IODA's measured share, never multiplied together, for example "IODA sees 40% fewer address blocks answering than normal. About 50 million people use the internet in this country (ITU, year)." (Example numbers.)

## 8. What Cloudflare Radar would change

Cloudflare Radar is free, but its API needs a token.
- **Terms:** according to a search result quoting Radar's about page (https://radar.cloudflare.com/about), data from the Radar API and downloads "is made available under the CC BY-NC 4.0 license", attribution is encouraged, and exceptions go to radar@cloudflare.com. The page itself refused our automated read (HTTP 403), so this must be read directly before relying on it. If confirmed, a free, non-commercial public page with a credit fits that licence. This is the line IODA fails today.
- **Token:** the token must not be in a public page. That needs either a tiny server (for example a free Cloudflare Worker) that adds the token and passes answers on, or a scheduled GitHub Action that keeps the token as a secret and writes static JSON for the page. The Action needs no server but is only as fresh as its schedule.
- **What it measures:** Radar's view comes from Cloudflare's own traffic, plus its own outage annotations. That is one company's view, not an independent research measure like IODA, and the page would have to say so.
- **Not checked yet:** Radar's outage and traffic-anomaly endpoints, their history length and their rate limits. That would be a separate Day 0, with its own pass bar.

## 9. Documentation requests (not data calls)

Reading the documentation took 11 page requests on top of the 12 data calls. 4 of them went to the API host, none to a data endpoint: the Swagger page twice, and two spec addresses that do not exist (404). The other 7 went to the IODA website (5), GitHub (1) and GitHub's raw file server (1). There were also 4 web searches and one refused read of Radar's about page.
