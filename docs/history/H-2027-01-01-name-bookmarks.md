---
id: H-2027-01-01-name-bookmarks
title: The project has the name bookmarks
adrs: [ADR-0001, ADR-0002, ADR-0003, ADR-0006, ADR-2026-12-30-7xt]
skills: [r-plan, r-develop, r-review, r-record, r-node, r-shell, r-api-design]
roadmap: []
proposals: []
---

# The project has the name bookmarks

## Plan

The project, its command, its image, its packages, its variables, its demo folders, and its name in `GET /health` are `bookmarks`. Before, they were `dashboard`. The GitHub repository already has the new name. Out of scope: the stored data of the owner, which a command of `rbe/orgme` moves, and `rbe/ralfskills` in `apm.yml`.

- size: large, because more than 20 files change.
- boundary: `server/subsystem.mjs` owns the name in the contract, the Makefile owns the name of the image, and `src/markdown.ts` alone reads and writes the board file, whose form does not change.
- plan review: read by the orchestrator. The name of the board file must stay, as [ADR-0006](../adr/ADR-0006.md) says, and the first line of the file must stay, because the parser compares it.
- security: the listener, the token check, and the certificate stay as they are. Only the names of the variables change.
- privacy: no new personal data, and the demo data stays invented.
- ux-ui-design: the title of the page and of the group in OrgMe is "Bookmarks" in both languages.
- api-design: `/api/dashboard` becomes `/api/board`, and the variables `DASHBOARD_*` become `BOOKMARKS_*`. This breaks each caller, so the version is 3.0.0 for the program and for the client. The client was never published.
- observability: the log lines start with `Bookmarks:`.
- performance: no data path changes.

## Develop

The names changed in the code, the tests, the contract file, the client, the Makefile, and the documents. The language skills are `r-node` and `r-shell`.

- Decided: the route is `/api/board` and not `/api/bookmarks`, because it serves the board file and the glossary calls it so. If wrong: OrgMe and the client change one string.
- Decided: the keys in the browser storage get new names, so the view, the grouping, and the language start at their defaults once. If wrong: the owner chooses them again.
- Decided: an old variable such as `DASHBOARD_FILE` has no effect and no message. If wrong: a start with the old variable shows an empty board in `data/`.

## Review

Not invoked yet.
