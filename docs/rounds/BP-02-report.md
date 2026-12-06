# BP-02 report: quiet line, CI and polish

Written 2026-12-06 for the reviewer. Branch `bp-02-polish`.

## Part A: can one 7-day answer serve both windows?

### Pass bar (written before looking at the result)

Data: the two saved BP-01 answers in `local-data/bp01/` (`events-24h.json` and `events-7d.json`), no new calls.

1. Take every event in the 7-day answer and keep those that overlap the 24 hours before the 7-day answer's time. "Overlap" means the event started before that time and ended after the time minus 24 hours. The 7-day answer's time is its `until` parameter (the end of the window it was asked for).
2. Key each event by (country, signal, start), in both the filtered set and the 24-hour answer.
3. **Pass** if the two sets of keys are identical. Durations of still-running events may differ by a few seconds (the answers were taken seconds apart); that is allowed and reported, not failed.
4. **Fail** if any key is in one set and not the other. The report then says which set had the extra keys and why.

### Result

(Filled in after the check.)
