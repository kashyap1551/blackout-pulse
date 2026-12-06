# BP-04 report: one call per visit, and safe releases

Branch `bp-04-one-call`, made from `main` after BP-03 was merged. Pushed, not merged.

## What changed

- **One IODA call per visit.** The page asks once for the last 7 days with the 60-day lookback. The 24-hour view, the 7-day view and the quiet line are all built from that one answer.
  - `src/lib/answer.js` (new) holds `createAnswerSource`, which decides whether to call. It reuses a good answer for 5 minutes, shares a call already on its way (never two at once) and never reuses a failure. It keeps the request's `until` with the answer.
  - `src/lib/answer.js` also holds `buildWindowView`, which builds one window's view from the answer.
  - `src/lib/events.js` has a new pure `filterToWindow(events, until, seconds)`. It keeps events with `start < until` and `start + duration > until − seconds`. Events stay whole, so a long outage keeps its real start.
  - `src/app.js` asks the answer source on every load and window switch, and the second-call code is gone. The quiet line's "still loading" and "7-day call failed" cases are gone from `renderQuietLine`, because there is no separate 7-day call any more.
  - `buildView` takes the whole answer's event count for IODA's 500-event cut-off warning. The 24-hour view now warns when the 7-day answer it was cut from reached the limit.
- **Safe releases.** Every file the page loads from this site carries `?v=<version>`:
  - `styles.css`, `favicon.svg` and `src/app.js` in `index.html`;
  - every relative import in `src/`;
  - the map's address, `assets/world.svg`, in `src/app.js`.
- **The version** is the first 10 characters of a SHA-256 over `index.html`, `styles.css`, `src/**/*.js`, `assets/world.svg` and `favicon.svg`. Version tags are removed from each file before hashing, so stamping never changes the version it writes. The current version is `6d8f888e4b`.
- **`npm run stamp`** runs `scripts/stamp.mjs` (Node only, no dependencies) and writes the version into every address. It is idempotent: a second run reports "Every address already carries it."
- **`tests/stamp.test.js`** finds every local address in `index.html`, `styles.css` and `src/` on its own, without the stamp script's patterns. It fails if any address lacks exactly the current version, or names a file that does not exist.
  - CI runs it as part of `npm run verify`.
  - The workflow also has a step that runs `npm run stamp && git diff --exit-code`.
  - Check: after adding one comment line to `styles.css` without stamping, the test failed by name. With the file restored, it passed.
- **README:**
  - the note on calls now says "one call per visit";
  - "Run it on your computer" has a new line: run `npm run stamp` before committing page changes.
- DECISIONS has the two `[BP-04]` lines. HANDOFF is updated.
- The Content-Security-Policy is unchanged and has no `'unsafe-inline'`.

## Tests

`npm run verify`: lint clean, **74 passed, 0 failed** (59 before this round). `npm run stamp` leaves no changes.

The round's tests, all in `tests/bp04.test.js`, written and committed before the code:

| # | Test | Result |
|---|---|---|
| 1 | Filtered to 24 hours, an event that started 30 days ago and is still running is kept, with its real start (6 Nov, 04:15 UTC) | pass |
| 2 | Drops an event that ended 30 h ago, keeps one that ended 23 h ago, drops one that ended exactly 24 h ago | pass |
| 3 | Page load makes exactly 1 call; switching to 7d and back makes 0; a switch after 5 minutes makes 1. Uses a fake fetch that counts calls and a fake clock; also checks the one URL is 7 days with `extendWindow=5184000` | pass |
| 4 | The quiet line's 7-day count comes from the same answer as the 24-hour view (and the fake IODA saw 1 call) | pass |
| 5 | Both views show the same "Checked at" | pass |
| 6 | If the one call fails (error or timeout), both views show the error and there is no quiet line | pass |
| 7 | All earlier tests still pass | pass |

Extra tests in the same file, all passing:
- an event starting at `until` is dropped;
- three calls at once make 1 call;
- the request's `until` is kept with the answer;
- a failed answer is not reused;
- the cut-off warning shows in both views when the one answer has 500 events.

`tests/stamp.test.js` adds 4 tests, all passing:
- the version is 10 hexadecimal characters;
- the version covers the listed files;
- every address carries exactly the current version;
- every tagged address names a file that exists.

Earlier tests updated (test 7):

- `tests/bp02.test.js`, "is not shown on error, timeout or while loading": the check that the quiet line waits while "the 7-day count is still on its way" is removed, because there is no second call to wait for. The `sevenDay: null` check stays.
- `tests/bp02.test.js`, "still points to the last 7 days when the 7-day count could not be fetched": replaced by "is not shown without a 7-day answer". The 7-day count now comes from the same answer, so it cannot fail on its own.
- `tests/bp02.test.js`, "has a favicon and serves files as they are on Pages": the favicon address now carries the version tag. It is matched as `favicon.svg?v=` plus 10 hexadecimal characters, so this test never needs restamping.
- `tests/bp03.test.js` is unchanged. `eventsUrl` still builds either window; the page now uses only the 7-day one.

## Deliberate break

I changed `filterToWindow` to "started in the last 24 hours" (`start >= until − 86400 && start < until`) and ran the tests:

```
× keeps an event that started 30 days ago and is still running, with its real start
× drops an event that ended 30 h ago, keeps one that ended 23 h ago, drops one that ended exactly 24 h ago
Tests  2 failed | 68 passed (70)
```

Test 1 failed by name. Test 2 failed too, because its 23-hour event started 30 hours ago. After I restored the filter: 70 passed. No break remains (a search for "BREAK" in `src/` finds nothing).

## Which way module tags work, and why

**A tag in each import line** (`import { … } from './events.js?v=6d8f888e4b'`), not an import map.

- **Keeps the CSP as strict as it is.** An import map is an inline script, so the CSP would need its hash, and `npm run stamp` would have to rewrite that hash every release. A wrong hash breaks every module on the page. Import-line tags need no change to the CSP at all.
- **Checked in both runners.**
  - Vitest: the whole suite runs through the tagged imports inside `src/`. For example, `answer.js` imports `./events.js?v=…`.
  - Node 24: `import('./src/lib/answer.js')` loaded and ran through its tagged imports.
  - Tests import modules without tags (`../src/lib/events.js`), and that still works.
- **Simple to stamp and to check.** It is a plain text rewrite of quoted relative paths, and the test finds the same addresses with its own pattern.
- **Cost, said plainly:**
  - In tests, a module imported both with and without a tag loads twice. That is harmless, because the modules keep no state at module level.
  - Any change gives every file a new address, so a release makes returning visitors fetch all page files again (about 250 KB, most of it the 209 KB map). That happens once per release.
- **`index.html` itself has no tag.** A returning visitor inside its 10-minute cache time may still get the old `index.html`. If so, every address in it is old too, so the visitor gets the old release whole, never a mix.

## Prove it: no mix of old and new files after a release

**Not cut: the full check was done.**

Setup: Chrome (headless, the installed Google Chrome), with the saved BP-03 7-day and 24-hour answers.
- A small local server sent `Cache-Control: max-age=600` and ETags, as GitHub Pages does. It served first `main`'s files (`git archive origin/main`), then this branch's files (`git archive HEAD`).
- Playwright's request routing turns off Chrome's HTTP cache, so IODA was answered through a DevTools Fetch interception limited to IODA's address. That leaves the cache on.

| Step | What the server was asked for |
|---|---|
| A. First visit, `main` | `200` for `/`, `styles.css`, `src/app.js`, `src/lib/ioda.js`, `events.js`, `render.js`, `time.js`, `names.js`, `assets/world.svg`, `favicon.svg` |
| B. Normal reload, still `main` (control) | Only `304 /`. Every other file came from Chrome's cache without asking. This is the mix risk this part removes. |
| C. Server switched to this branch, normal reload | `200 /` and `200` for all 10 page files, each with `?v=6d8f888e4b`: `styles.css`, `src/app.js`, `src/lib/answer.js`, `render.js`, `time.js`, `ioda.js`, `events.js`, `names.js`, `assets/world.svg`, `favicon.svg` |

**Result: pass.**
- Every file in step C came from the new version.
- None came from the cache.
- There were no console errors.
- The page showed the 24-hour view with the quiet line.
- The IODA requests show the change as well: `main` made 2 calls per load (24 hours, then 7 days for the quiet line); this branch made 1 (7 days).

Note: Chrome's own "from cache" flag, read through DevTools, did not mark the scripts in step B. The server's log is the record used here.

## IODA calls: 1 of 2

Ledger: `local-data/bp04/calls.json` (gitignored). All other checks used the saved answers in `local-data/bp03/`. The live script stopped any IODA request beyond the 2nd before it left the browser; none was stopped.

| # | By | What | Result |
|---|---|---|---|
| 1 | One real page load (Chrome, localhost:8080) | 7 days, `extendWindow=5184000` | HTTP 200, 9.8 s, 26.8 KB, 116 events; `Access-Control-Allow-Origin` echoed the page's origin |

The switch to the 7-day view after it made **0** calls. That answer was fresh: IODA's `responseTime` was 08:10 UTC, against 07:05 UTC for the saved BP-03 answer. It held the same 116 events as the saved one, so nothing changed in that hour.

## Looking at it

Saved BP-03 answer; screenshots of this page only, in `screenshots/` (gitignored).

- **24-hour view** (`bp04-1-desktop-24h.png`): "Last 24 hours: 0 countries with an outage, 34 countries with one signal only." This is the same as BP-03's separate 24-hour answer.
- **Quiet line**: "Quiet in the last 24 hours: no country where two signals agree. Last 7 days: 4 countries had an outage." with "Show the last 7 days".
- **Switch to 7 days** (`bp04-2-desktop-7d.png`): made no new request (1 request in total). The summary reads "Last 7 days: 4 countries with an outage, 62 countries with one signal only." 4 countries are coloured as outages. Focus moved to the summary.
- **Back to 24 hours**: still 1 request. "Checked at 6 Dec, 09:09 CET" was the same in all three views.
- **Armenia's real start**: "8 Oct, 18:20 CEST, Ongoing" in the list, and "Started 8 Oct, 18:20 CEST. Ongoing." in the detail panel.
- **5-minute reuse in the browser** (Playwright's clock):
  - load: 1 call; switch to 7 days: still 1;
  - after moving the clock on by 5 minutes 1 second, the next switch made 1 new call (2 in total) and showed the new "Checked at".
- **Phone at 390 px** (`bp04-3-phone-24h.png`): page width 390 (no sideways scroll). The quiet line wraps cleanly. Switching to 7 days made no new request.
- **Error state** (`bp04-4-phone-error.png`): with the one call failing, both views show "IODA did not answer. Try again in a few minutes."
  - There is no quiet line, no "Checked at", no list and no coloured countries.
  - Switching to 7 days asked again (a failure is never reused).
  - The only console errors were the browser's own lines for the two deliberately failed requests.
- **Live load** (`bp04-5-live-24h.png`, `bp04-6-live-7d.png`): the same as above with IODA's real answer.
  - The quiet line was shown.
  - The 7-day switch made no call.
  - "Checked at 6 Dec, 09:10 CET" was the same in both views.
  - Armenia: 8 Oct, 18:20 CEST, Ongoing.
  - No console errors, no requests to any other site.

## DRAFT wording

No wording on the page was added. One case of the quiet line was removed: the first sentence plus the button, which showed when the separate 7-day call failed. That case cannot happen any more. New wording in the README:

| Where | Wording (DRAFT) |
|---|---|
| README, note on calls | "One call per visit: the page asks IODA once for the last 7 days and builds the 24-hour view, the 7-day view and the quiet line from that one answer. Switching windows makes no new call; after 5 minutes, the next switch asks again. The call asks IODA to look back 60 days (`extendWindow`), so outages that began weeks ago and are still going are shown, with their real start. An answer takes 5 to 15 seconds." |
| README, Run it on your computer | "Run `npm run stamp` before committing page changes: it writes the release version into every file address, so returning visitors get all of a new release, never a mix of old and new files. A test fails if you forget." |

## Slips, said plainly

- On its first run, my test 1 expected "6 Nov, 04:15 UTC" with plain spaces. The list keeps times together with no-break spaces (since BP-02), so the test failed against correct code. I fixed the test to compare with the spaces normalised. The code was not changed for it.
- In DECISIONS, the first `[BP-04]` line is the owner's wording plus one sentence of mine, saying what the page now asks for.

## Recommended next step

A page left open keeps its answer until the visitor switches windows after 5 minutes. Add a quiet "Check again" control that appears once the answer is older than 5 minutes. It would make one new 7-day call through the same answer source, keeping all the current protections.
