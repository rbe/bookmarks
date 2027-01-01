---
id: H-2027-01-01-board-file-name
title: The board file is board.md
adrs: [ADR-0001, ADR-0006]
skills: [r-plan, r-develop, r-node, r-review, r-release, r-record]
roadmap: []
proposals: []
---

# The board file is board.md

## Plan

The owner asked on 2027-01-01 to take the old name `dashboard` out of the board file too. The file is `board.md` instead of `dashboard.md`, and its first line is `<!-- local board data; not for git -->`. Out of scope: a board file with a name other than `dashboard.md`.

- size: normal, because the default file name and a line in the file of the user change.
- boundary: the server owns the board file. `createStore` in `server/board-api.mjs` is the only code that creates, renames, or writes it, and every route uses it.
- rule change: [ADR-0001](../adr/ADR-0001.md), [ADR-0006](../adr/ADR-0006.md): "Fix for board files and JSON files. Clean up old repository names.", 2027-01-01.
- The name is `board.md` and not `bookmarks.md`, because the route is `/api/board` for the same reason: a later name of the project does not change it.

## Develop

`r-node` was used. `src/markdown.ts` knows the former first line, so an old file opens without a leftover line, and the next save writes the new line. The version is 4.0.0, because the default file has a new name. The client stays at 3.0.0.

- Decided: the server renames a `dashboard.md` beside a missing `board.md` and logs it, because an empty board after the update looks like lost data. If wrong: a file of a different program with the name `dashboard.md` in the data folder gets a new name. No text in it changes.
- Failed: no rename by the server and a text in the README, because `r-reviewer` showed that one start writes an empty `board.md`, and then the move needs work by hand.

## Review

All six gates passed on this machine with `TOOLS=host` after the last edit, and no test was skipped.

- security: the server renames one file with a fixed name in its own data folder. No request chooses the name.
- privacy: the log line names the two paths and no text of the board.
- ux-ui-design: no screen changes. The owner sees the board as before.
- api-design: no route and no body changes.
- observability: one line says which file got a new name, and a failed read logs its error code.
- performance: one more look at the file system, only while `board.md` is missing.
- r-reviewer: 6 findings. Corrected: the wrong statement about `make move-names`, the launcher of an older version, the empty board, and the empty Review section. A second review looked at the rename by the server and found no data loss. Its 3 findings are corrected: the README names the case of `--file`, [ADR-0001](../adr/ADR-0001.md) states the rename in its rule, and a failed read writes its error code to the log.
- regression: none, no code was wrong.
- plan: proven: the file has the new name and the new first line, and an old file opens without loss, `server/board-api.test.mjs` and `src/markdown.test.ts`.
