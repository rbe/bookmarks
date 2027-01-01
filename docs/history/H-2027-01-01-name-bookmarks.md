---
id: H-2027-01-01-name-bookmarks
title: The project has the name bookmarks
adrs: [ADR-0001, ADR-0002, ADR-0003, ADR-0006, ADR-2026-12-30-7xt]
skills: [r-plan, r-develop, r-review, r-record, r-node, r-shell, r-api-design, r-security, r-privacy, r-ux-ui-design, r-observability, r-performance]
roadmap: []
proposals: []
---

# The project has the name bookmarks

## Plan

The project, its command, its image, its packages, its variables, its demo folders, and its name in `GET /health` are `bookmarks`. Before, they were `dashboard`. The GitHub repository already has the new name. Out of scope: the stored data of the owner, which `make move-names` of `rbe/orgme` moves, also the launcher folder `~/.local/share/dashboard`, and `rbe/ralfskills` in `apm.yml`.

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

The pin of `@rbe/orgme-contract` moves to v0.19.0, the version that lists `bookmarks`. The names changed in the code, the tests, the contract file, the client, the Makefile, and the documents. The language skills are `r-node` and `r-shell`.

- Decided: the route is `/api/board` and not `/api/bookmarks`, because it serves the board file and the glossary calls it so. If wrong: OrgMe and the client change one string.
- Decided: the keys in the browser storage get new names, so the view, the grouping, the folded groups, and the language start at their defaults once. If wrong: the owner chooses them again.
- Decided: an old variable such as `DASHBOARD_FILE` has no effect and no message. If wrong: a start with the old variable shows an empty board in `data/`.

## Review

All six gates passed on this machine with `TOOLS=host`, and no test was skipped. `make integration` runs nothing here. The image was not built here, because there is no Podman; the CI job `build` builds it and runs the smoke check.

- security: no secret in the diff; the listener, the token check, and the limits of the input are unchanged.
- privacy: no personal data in the diff, and the demo data is the same.
- ux-ui-design: only the title and one message have another word.
- api-design: contract file, handler, client, and schema changed together, and `shared/contract.test.ts` compares them.
- observability: no log line has new content, only another name at its start.
- performance: no data path changes.
- r-reviewer: five findings. Fixed here: two texts that read like browser bookmarks, the unnamed pin, the launcher folder, and the list of skills. The missing line `rule change:` stays open, because the owner has not written words about these rules. So the merge waits for the owner.
- regression: none, this change fixes no fault.
- plan: proven: the command, the name in `GET /health`, and the variables, `server/cli.test.mjs` and `server/subsystem.test.mjs`.
- plan: proven: the route `/api/board`, `shared/contract.test.ts` and a request to the started server.
- plan: proven: the demo folders, `scripts/demo/demo-data.test.mjs`.
- plan: proven: the board file keeps its name and its first line, `server/subsystem.test.mjs` and `src/markdown.test.ts`.
- plan: proven: no old name is left outside the board file and the sentence about the rename, `git grep` over the repository.

Left alone: `rbe/ralfskills` in `apm.yml`, and the image `ghcr.io/rbe/dashboard`, which GitHub cannot rename.
