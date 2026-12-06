# Blackout Pulse — project rules for Claude Code

Blackout Pulse answers one question on one page: where is the internet down right now, compared with normal? It uses free public outage data and is for anyone, anywhere. It is part of the owner's Pulse family, after Rail Pulse (~/Desktop/rail-pulse).

Rules that always apply:
- Never read, print or copy `.env*` files or keys.
- In other repositories, only read docs, README files and front-end code, never `.env*`.
- Commits use the email 257561071+kashyap1551@users.noreply.github.com, with messages starting with the round id, for example "BP-01: ...".
- The repository is public. Commit no raw API dumps; keep them in gitignored folders.
- Honest numbers: every number says what it counts and which time it covers. Small samples are shown as counts. A source's own outage alerts are its claims, not ours, and the page says whose they are.
- Credit every data source on the page as its terms ask.
- Tests never call the network. Live calls happen only in scripts the round names.
- Never merge. After the first commit, never push to `main`. The GitHub command-line tool is not installed: push the branch, and the reviewer opens the pull request.
- Plain English, sentence case, no emoji. New wording is marked DRAFT in the round report.
