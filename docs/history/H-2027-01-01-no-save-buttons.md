---
id: H-2027-01-01-no-save-buttons
title: Remove the save buttons
adrs: [ADR-2027-01-01-n4s]
skills: [r-plan, r-record, r-develop, r-node, r-review, r-release]
roadmap: []
proposals: []
---

# Remove the save buttons

## Plan

The dialog of a system stores each change at once and has no save button. Out of scope: the form for an import, which is an action.

The owner was asked whether the save buttons on the other OrgMe pages should go too, and wrote on 2027-01-01: "Yes, all "Save"-buttons should go, each action persists".

- Two windows: a change of another window is never replaced without a choice of the owner.
- Error case: the dialog keeps the text, names the problem, and offers another try.
- size: normal, because it uses a rule and code that exist.
- boundary: `BoardFile` owns the queue of the writes, `useStoredSystem` owns the version that the dialog starts from, and the dialog owns the fields.
- security: no new listener, no secret, and no new input.
- privacy: no new personal data is stored or logged. The test data is invented.
- ux: a state line, and a conflict that only a button decides.
- api: no route changes.
- observability: a failed write shows in the dialog, or on the page when the dialog is gone.
- performance: each write sends the whole board, 600 ms after the last key.
- rule change: [ADR-2027-01-01-n4s](../adr/ADR-2027-01-01-n4s.md): "Yes, all "Save"-buttons should go, each action persists", 2027-01-01.

## Develop

- r-node: TypeScript. `@rbe/orgme-ui` goes to v0.2.0, and no dependency is new.
- Decided: a failed write of an open dialog leaves the queue, so that „Ohne Speichern schließen“ really drops it.

## Review

- security: no secret, no listener, no HTML from text.
- privacy: no log line, and the test data is invented.
- ux-ui: each button has a text, an error is an alert, the state is a status line, and closing waits for the write.
- api-design: no finding. No route changed.
- observability: a failed write shows in the dialog, or on the page when the dialog is gone.
- performance: no finding. The board is one small file.
- The reviewer read the diff after the implementer. No finding was left.
- plan: proven: a change is stored without a button, and another window is never replaced without a choice, `BoardPage.test.tsx`.
- plan: proven: a save without an answer is no change of another window, `changes.test.ts` and `BoardPage.test.tsx`.
- regression: not a fault.
