# Handoff

Last updated 2026-12-06, end of round BP-00.

## Where things stand
- Repository: https://github.com/kashyap1551/blackout-pulse. `main` holds the first commit only. Round work is on the branch `bp-00-day0`, pushed, not merged.
- The Day 0 test of IODA is done. Lines 1 to 3 of the pass bar pass; line 4 (terms) fails. Details: [day0/IODA-DAY0.md](day0/IODA-DAY0.md).
- Following the round, nothing else was built: no PRD, no page.
- Waiting on the owner: ask IODA for written permission, or run a Cloudflare Radar Day 0 (see section 8 of the Day 0 report).

## What is in the repository
- `scripts/day0-ioda.mjs`: the only script that calls the network. It makes the 12 Day 0 calls to IODA and refuses to run again if `local-data/day0/calls.json` exists. `--analyse` re-reads the saved answers with no calls.
- `scripts/lib/day0.mjs`: the pure helpers it uses (ranking countries, coverage, the two "normal" options). Tested.
- `tests/`: Vitest unit tests. `tests/no-network.js` makes any `fetch` in a test fail.
- `npm run verify`: ESLint, then the unit tests. There is no TypeScript. Playwright is not installed yet; add it when there is a page to test.

## Local only (gitignored)
- `local-data/day0/`: trimmed IODA answers from 2026-12-06 04:15–04:17 UTC (about 22 MB), the call log and `summary-analysis.json`. They are not in the repository; anyone else must re-run the script to get them, which costs calls.

## How to work here
- `npm install`, then `npm run verify`.
- Commit email: 257561071+kashyap1551@users.noreply.github.com (set in this repository's git config). Messages start with the round id.
- Read `CLAUDE.md` first.
