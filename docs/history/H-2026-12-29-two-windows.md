---
id: H-2026-12-29-two-windows
title: Two windows keep each other's changes
adrs: [ADR-0001, ADR-0002, ADR-0006]
skills: [r-develop, r-node, r-record, r-review, r-security, r-privacy, r-ux-ui-design, r-api-design, r-observability, r-performance]
roadmap: [W-2026-12-27-4zs]
proposals: []
---

# Two windows keep each other's changes

## Plan

The owner chose on 29 December 2026 to fix this defect now. `r-plan` ran without a question to the owner, because the board and the code answered each one.

- Which contract changes? Only `shared/openapi.json` of this repository. The common contract in `rbe/orgme-contract` has no rule on the body of a subsystem route, so it needs no change and no tag. OrgMe forwards the status and the body unchanged.
- What does a save on an older board answer? `409` with `{ "error": "conflict" }`, as the diary of rbe/ernaehrung does. A save without a revision gets `400` with `invalid-revision`. An old page then shows an error, and it removes nothing.
- What does the owner see? The page makes the change again on the newer board and says so. It asks only when both windows changed the same system.

Boundary: the server owns the check of the revision. `src/boardFile.ts` owns the board of this window and the saves. `src/changes.ts` holds each change as a function of a board. The page only shows them. Pattern: optimistic concurrency with a change that can run again.

Declined: a message that only asks for a reload, because the owner then types the change again. Out of scope: a page that follows changes of another window without a save.

- security: no new listener and no secret. The input `revision` is checked.
- privacy: no new data. The other version stays in the page.
- ux-ui: the form opens again with a notice in text, and the focus goes to the form.
- api-design: the statuses above. The contract changed with the handler.
- observability: a conflict is no fault, so the server logs nothing.
- performance: one SHA-256 of a file of at most 1 MB for each read and save.

## Develop

Language skill: `r-node`. The server got `revisionOf` and `replace`. The client package and the app have the version 2.0.0, because `PUT` now needs a revision. The page got `src/boardFile.ts`, `src/changes.ts`, `src/differences.ts`, and the notice in the form. `r-review` runs the gates.

The defect was reproduced in Chromium on the old code: two windows each added a system, both showed "Saved", and the file held only the second system. The new page did the same steps with both systems in the file.

The independent review found rare orders of events that still lost a change. `src/boardFile.ts` now covers them, with one test each: a reload of the file during a save, a save whose answer got lost, a new system whose id another window took first, and a page that the owner left during a save.

## Review

- security: no finding. No secret, no listener, the input `revision` is checked.
- privacy: no finding. The other version of a system shows only in the page.
- ux-ui: 2 findings, both fixed. An old error stayed after a later save, and the focus was lost when the dialog of a conflict closed.
- api-design: no finding.
- observability: 3 findings, all fixed. The cause of a failed save goes to the browser console, the message says what the owner can do, and the message about an old server fits each way to run it.
- performance: 1 finding, fixed. One import parses the bookmark file once.
- `r-reviewer`: 8 findings. 7 are fixed with tests. One waits as [W-2026-12-29-spr](../roadmap/W-2026-12-29-spr.md): the parser drops lines that it does not know. It is older than this change.
- Rules: each test names an ADR. The code follows the pattern of the Plan section. `README.md` describes the two windows and the new field.
- Left alone: ESLint warns about a missing dependency of one effect in `src/BoardPage.tsx`. The default branch has the same warning for the same effect.
- Two windows that add an equal system while one of them has no answer to its save get one system.

regression: `keeps the systems that both windows added, and says so` and `answers 409 and keeps what the other window saved` failed on the old code.
